# Contrato de bingo-web

Fuente de verdad de la API y de la base. Si un encargo o una especificación lo contradice, manda el contrato;
si el contrato contradice `docs/decisiones.md`, mandan las decisiones.

## 1. Alcance

- Qué es el sistema: preparación de bingos, de la hoja diseñada al PDF para imprimir.
- Módulos de la primera fase: login, usuarios, bingos.
- Fuera de alcance: venta y juego en línea por dinero.

## 2. Convenciones de la API

- Prefijo `/api`. Solo JSON. Cuerpo máximo 1 MiB. Campos desconocidos se rechazan.
- Peticiones que modifican: cabecera `X-Requested-With: bingo-web` (CSRF).
- Sesión por cookie `bingo-web_sid` (`HttpOnly`, `Secure`, `SameSite=Lax`).
- Fechas en ISO 8601 UTC. Dinero como cadena decimal, nunca número de coma flotante.
- Nunca se devuelve `clave`, `token` ni un hash.

### 2.1 Error único

```json
{ "error": { "codigo": "validacion", "mensaje": "Revisa los campos marcados.", "campos": { "correo": "…" } } }
```

| Situación | Estado | `codigo` |
|---|---|---|
| JSON roto, campo desconocido, tipo incorrecto | 400 | `solicitud_invalida` |
| Sin sesión | 401 | `no_autenticado` |
| Sin permiso o sin cabecera CSRF | 403 | `sin_permiso` / `csrf` |
| No existe o id mal formado | 404 | `no_encontrado` |
| Conflicto de negocio | 409 | código propio del módulo |
| Datos inaceptables | 422 | `validacion` + `campos` |
| Demasiados intentos | 429 | `demasiados_intentos` + `Retry-After` |
| Cualquier otro | 500 | `error_interno` (el detalle solo va al log) |

Orden de comprobaciones: 401/403 → id mal formado (404) → 400 → 422 → 404 → 409.

### 2.2 Paginación, filtros y orden

- `page` desde 1; `page_size` por defecto 20, máximo 100 (se recorta).
- Respuesta: `{ "items": [], "page": 1, "page_size": 20, "total": 0 }`. `items` nunca es `null`.
- Filtros y orden con lista blanca; un valor inválido da 422.

### 2.3 Política de eliminar

- **Desactivar y restaurar**: siempre disponibles para quien gestiona, idempotentes.
- **Eliminar** es borrado físico y solo procede si el registro está desactivado, no es protegido y nada lo usa.
  En uso: 409 `<modulo>_en_uso` con `uso: { "<referencia>": <conteo> }`.

## 3. Roles y permisos

Permisos con forma `recurso:accion`. Cualquier acción implica `:ver`. Los roles se crean y editan desde la web (tabla `roles`).

| Rol | Id | Descripción |
|---|---|---|
| Administrador | 1 | Acceso total |
| Operador | 2 | Viene creado y se puede cambiar; de fábrica, prepara y dirige los bingos |

| Permiso | Administrador | Operador (de fábrica) |
|---|---|---|
| `usuarios:gestionar` (no se puede dar a otro rol) | sí | no |
| `eventos:ver` | sí | sí |
| `eventos:gestionar` | sí | sí |
| `eventos:eliminar` | sí | sí |
| `eventos:jugar` | sí | sí |
| `auditoria:ver` | sí | no |

## 4. Sesión y login

La especificación completa y fija está en `docs/modulos/usuarios.md`; aquí va solo el resumen.

- Hash de claves: bcrypt, coste 12. Tiempo de respuesta uniforme exista o no la cuenta.
- Límite de intentos por par correo + IP, por IP y por correo global: <valores>.
- Duración de la sesión y purga: <…>
- Rutas públicas: login, logout y `/healthz`. Todo lo demás exige sesión.

## 5. Auditoría

- Se audita lo que **cambia** datos: quién, qué acción, sobre qué, IP y cuándo.
- No se auditan lecturas, rechazos, ediciones sin cambios ni secretos.
- Se escribe en la misma transacción que el cambio: si no se puede auditar, no se cambia nada.

## 6. Base de datos

- Motor y versión: PostgreSQL 18. Codificación UTF-8; horas en `timestamptz` (UTC).
- Tablas nuevas: `snake_case` en plural y sin prefijo (`usuarios`, `sesiones`); claves `bigint GENERATED ALWAYS AS
  IDENTITY`; unicidad sin distinguir mayúsculas con índice único sobre `lower(columna)`.
- Aislamiento de las escrituras: `READ COMMITTED`.
- Todo SQL es constante y parametrizado. Sin `SELECT *`.
- Migraciones numeradas por rangos; una migración aplicada no se edita.

| Módulo | Rango de migraciones |
|---|---|
| Fundación (paquetes compartidos, auditoría) | `0001`–`0099` |
| Login (incluye la tabla `usuarios`, de la que dependen las sesiones) | `0100`–`0199` |
| Usuarios | `0200`–`0299` |
| Bingos (`eventos`, `hojas`, `cartones`) | `0300`–`0399` |
| Actualización (`actualizaciones`) | `0800`–`0899` |

## 7. Costuras congeladas

Lo que ningún constructor edita. Un cambio aquí se pide como CAMBIO SOLICITADO.

- Backend: `app`, `cmd`, `auth`, `authz`, `httpx`, `dbx`, `auditoria`, `password`, `config`, `migrate`,
  `archtest`, `testsupport`.
- Frontend: `src/app`, `src/components`, `src/lib`, `src/test`, configuración (`package.json`, lockfile,
  ESLint, Vite, TypeScript).
- Raíz: `docker/`, `scripts/`, `docs/`.

Firmas que entrega cada módulo:

```go
func NewService(db *sql.DB) *Service
func (s *Service) ConLogger(l *slog.Logger) *Service
func NewHandler(svc *Service) *Handler
func (h *Handler) Register(mux *http.ServeMux, mw auth.Middlewares)
```

```ts
export const <modulo>Routes: RouteObject[]
```

## 8 en adelante. Una sección por módulo

### 8. Bingos (`/api/eventos`)

Permisos: leer y descargar `eventos:ver`; eliminar `eventos:eliminar`; lo demás `eventos:gestionar`.

| Ruta | Qué hace |
|---|---|
| `GET /api/eventos?q&archivados&page&page_size` | Lista |
| `POST /api/eventos` · `GET/PUT/DELETE /api/eventos/{id}` | Alta, detalle, edición y borrado (nunca durante una jugada) |
| `POST /api/eventos/{id}/duplicar` · `/archivar` · `/restaurar` | Copia sin hojas ni fecha; archivo |
| `GET /api/eventos/{id}/imagenes/{imagen}` | Contenido de una imagen de la hoja (JPEG, o PNG si tiene transparencia) |
| `GET /api/eventos/{id}/revision` | Compara entre sí todas las tablas generadas y dice si alguna se repite |
| `POST /api/eventos/{id}/hojas` (`{"cantidad": n}`) | Genera hojas a continuación de la última |
| `GET /api/eventos/{id}/hojas/{numero}` | Una hoja con su código y sus cartones |
| `GET /api/eventos/{id}/pdf?desde&hasta` · `/muestra` | PDF de hojas reales · hoja de prueba que no se guarda |

- Una figura es una máscara de 25 caracteres 0/1 por filas; el centro (posición 12) en 0 es la casilla LIBRE; mínimo 4 casillas.
- `imagenes` lleva las que quedan, en orden: `{id}` si ya estaba o `{imagen: base64}` si es nueva, con `lugar` (`izquierda`,
  `centro`, `derecha`, `completo`, `tabla`), `tabla` (0 = todas) y `tamano`. Máximo 10; el cuerpo admite 12 MiB.
- `encabezado`: alineación, fondo, tamaño y color de cada texto; un color vacío es el automático. Con `sin_rotulo` la hoja es una sola tabla:
  no se imprime «Tabla 1»… y arriba dice «Tabla N.º»; el juego también lo recibe en `evento`.
- `numeros_iguales`: todas las tablas de la hoja salen de los mismos números. Se fija con la primera hoja.
- Límites: 2000 hojas por pedido y por PDF, 10000 por evento.
- Errores propios (409): `evento_con_hojas`, `evento_archivado`, `partida_abierta`, `figura_insuficiente`.

### 9. Usuarios (`/api/usuarios`, `/api/roles`, `/api/perfil`)

Rutas, reglas y códigos de error: `docs/modulos/usuarios.md` secciones 5 y 6, tal cual. Lo ajustable quedó así:

- Teléfono opcional y no único (7 a 10 dígitos); dirección opcional. No existe `telefono_duplicado`.
- Cada evento del historial trae también `actor_nombre` (vacío si lo hizo el sistema).

### 10. Registros (`/api/auditoria`, `/api/accesos`)

Permiso `auditoria:ver`. Solo `GET`, paginados, del más reciente al más antiguo. Reglas: `docs/registros.md`.

| Ruta | Filtros |
|---|---|
| `GET /api/auditoria` | `q` (persona u objeto), `tipo` (`usuario`, `evento`), `accion`, `desde`, `hasta` |
| `GET /api/accesos` | `q` (correo, nombre o IP), `resultado` (`ok`, `fallidos`, `salida`, `sesion_revocada`), `desde`, `hasta` |

- `desde` y `hasta` son días (`AAAA-MM-DD`) en hora de Ecuador; los dos se incluyen completos.
- `objetivo_nombre` es el nombre actual o, si el registro se eliminó, el que guardó el detalle; `objetivo_existe` lo distingue.
- `accesos.motivo` solo va con `sesion_revocada`: `cuenta_desactivada`, `clave_fijada`, `clave_cambiada`, `nuevo_ingreso`.

### 11. Día del bingo (`/api/eventos/{id}/juego`)

Leer: `eventos:ver`. Todo `POST`: `eventos:jugar`; responde con el estado completo.

| Ruta | Qué hace |
|---|---|
| `GET …/juego` | Evento, última partida (abierta o cerrada) y anteriores |
| `POST …/juego/terminar` · `/continuar` (`partida`) | Dan el bingo por acabado (cierra la jugada en curso) o lo deshacen |
| `GET …/juego/completos` | Cuántas tablas completaron la figura y cuántas están a un número; `faltan`: números que le quedan a la más cercana, y `cercanos`, cuántas están igual. Exige `eventos:jugar` |
| `GET …/juego/hoja/{número o código}` | Qué le falta a cada tabla de esa hoja y su código; 404 si no es de este bingo |
| `POST …/juego/abrir` (`modalidad`: `llena`, `quina`, `cruz` o `loco`, vacía = `llena`; `sigue`: `quina` o `llena`, solo y siempre con `loco`; `tablas`, `desde` y `hasta`: hojas que entran; 0 y 0 = todas) · `/cerrar` · `/reabrir` | Partida |
| `POST …/juego/cantar` (`partida`, `numero`, `cantadas`) | `numero` 0 lo saca al azar |
| `POST …/juego/anular` (`partida`, `cantadas`) | Quita el último |
| `POST …/juego/premiar` (`codigo` o `hoja`, `tabla`; desde entonces lo ve el público) · `/quitar-premio` (`hoja`, `tabla`) | Ganadores |

- `partida` y `cantadas` son lo que veía quien pide: si ya no coincide, 409 `partida_cambio` y no se hace nada.
- Una partida abierta por bingo como mucho. Mientras dure no se generan hojas ni se archiva (409 `partida_abierta`).
- Otros 409: `numero_repetido`, `carton_incompleto`, `con_ganadores`, `partida_cerrada`, `sin_hojas`, `sin_numeros`,
  `evento_archivado`, `bingo_terminado`.
- El QR de la hoja lleva `{PUBLIC_URL}/eventos/{id}/juego?hoja={codigo}`; sin `PUBLIC_URL`, solo el código. Con `encabezado.sin_qr` no se imprime.
