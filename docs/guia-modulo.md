# Guía de módulo de bingo-web

Cómo se construye un módulo. Se completa con nombres reales de archivos y funciones cuando el **módulo de
referencia** (Usuarios) está aprobado. Un constructor sin contexto previo debe poder construir un módulo
entero con esta guía y el contrato de su módulo.

El módulo de referencia se construye siempre según `docs/modulos/usuarios.md`, que es una especificación fija.

Orden de lectura: contrato del módulo → `docs/decisiones.md` → esta guía → `docs/contrato.md` secciones 2, 6 y 7
→ el código del módulo de referencia.

## 1. Principios

- El servidor decide; la interfaz solo ofrece lo que el rol puede hacer.
- Mínimo privilegio y defensa en profundidad: permiso en la ruta **y** en el servicio.
- SQL siempre constante y parametrizado.
- Nada de `clave`, `token` ni hashes en respuestas, logs ni errores.
- Una prueba que no falla cuando rompes el código a propósito no prueba nada.
- Todo módulo cumple `docs/seguridad.md` (sección 8) y `docs/registros.md` (auditar lo que cambia).
- Si algo es ambiguo o imposible, no se improvisa: va al informe como CAMBIO SOLICITADO o como DECISIÓN.

## 2. Piezas de un módulo

### Backend: `api/internal/<modulo>/`

| Archivo | Responsabilidad |
|---|---|
| `service.go` | `Service`, `NewService`, `ConLogger`, actor, comprobación de permiso. La cabecera documenta el orden de bloqueos |
| `handler.go` | `Handler`, `NewHandler`, `Register`, `responderError`, un método por ruta |
| `modelo.go` | Tipos de respuesta **sin campos secretos**, lectura y escaneo de filas |
| `validacion.go` | Una struct de entrada por operación; `validar()` devuelve todos los errores a la vez |
| `errores.go` | Errores de negocio con nombre |
| `consultas.go` | **Todo el SQL como constantes** |
| `lectura.go` / `escritura.go` | Listado y detalle / crear, editar, cambiar estado, eliminar |
| `auditoria.go` | Solo si el módulo audita |
| `*_test.go` | Ver sección 4 |

Fuera del paquete: `api/migrations/NNNN_<tabla>.sql` (si hay tabla nueva) y `api/openapi/<modulo>.yaml` (siempre).

### Frontend: `web/src/features/<modulo>/`

| Archivo | Responsabilidad |
|---|---|
| `tipos.ts` | Interfaces del JSON del contrato |
| `api.ts` | Funciones finas sobre el cliente compartido |
| `hooks.ts` | TanStack Query: claves de lo general a lo particular, mutaciones que invalidan |
| `esquemas.ts` | zod por formulario y conversores al cuerpo de la petición |
| `parametrosUrl.ts` | Estado de la lista en la URL |
| `routes.tsx`, `index.ts` | Rutas hijas relativas · punto de entrada público |
| `*Page.tsx` y componentes | Lista, alta, detalle, formulario, diálogos |
| `soporte-pruebas.tsx`, `*.test.tsx` | Datos inventados, manejadores MSW, pruebas |

**Orden de trabajo:** migración → modelo, errores, consultas → validación → servicio → handler → pruebas del
backend → OpenAPI → tipos, api, hooks → esquemas → pantallas → pruebas del front → mutaciones → informe.

## 3. Convenciones del backend

- Identificadores, comentarios y mensajes en español.
- Un módulo **no importa a otro módulo de negocio**: solo los paquetes compartidos.
- Validación en el servicio, antes de tomar bloqueos y antes del trabajo lento. Longitudes en caracteres, no bytes.
- Orden de un listado: una consulta completa y constante por combinación; nunca se concatena la columna.
- Transacciones con el ayudante compartido; la función debe poder ejecutarse más de una vez.
- Efectos externos **después** de confirmar, nunca dentro de la transacción, e idempotentes.
- Lo que pertenece a un registro hijo se acota por el id del hijo, nunca por el del padre
  (ejemplo: lo de un contrato, por `id_contrato`, no por `id_cliente`).
- Una operación que cambia varias tablas va en una sola transacción.
- Hora: UTC siempre en la API.

## 4. Pruebas obligatorias del backend

| Prueba | Qué exige |
|---|---|
| Matriz ruta × rol × sin sesión | 401, 403 o éxito por cada combinación; lo denegado no cambia nada |
| Defensa en profundidad | Llamar al servicio sin HTTP; CSRF |
| No filtración | Valores centinela en columnas sensibles; ni en respuestas ni en el log, tampoco en un 500 |
| Validación campo a campo | Un caso por campo y regla; límites exactos aceptados; varios errores juntos |
| Entrada hostil | JSON roto, campo desconocido, tipo erróneo, cuerpo demasiado grande |
| Formato de error e ids | `0`, `-1`, `01`, `1e3`, desbordes → 404 sin efectos |
| Idempotencia | Segunda llamada: mismo resultado, sin auditar de nuevo |
| Concurrencia (si aplica) | Invariantes, no tiempos; el bloqueo es real y no se fuga |
| Auditoría (si audita) | Actor, objetivo, IP, fecha; los rechazos no auditan |
| Listados | Búsqueda con comodines literales, orden malicioso, paginación, vacío = `[]` |
| Migración (si hay tabla) | Aplicada dos veces no falla; solo crea lo suyo |
| OpenAPI | Las rutas del YAML coinciden exactamente con las registradas |
| Eliminar | Activo, en uso por cada referencia, protegido, inexistente, éxito |

**Mutaciones manuales**, antes del informe: quitar la comprobación de permiso, quitar el permiso de una ruta,
quitar un bloqueo, quitar la auditoría, devolver una columna secreta, invertir una comparación. Protocolo:
árbol limpio → mutar un archivo → correr la prueba → ver el fallo → `git restore -- <archivo>`.

## 5. Convenciones del frontend

- Tres estados en cada pantalla: carga, error con «Reintentar» y vacío (con y sin filtros).
- Formularios accesibles: etiqueta asociada, `aria-invalid`, error descrito, foco al primer campo con error,
  botón deshabilitado mientras envía, no se pierde lo escrito ante un error.
- Errores del servidor al formulario: 422 a cada campo, 409 con código propio a su campo, lo demás a un aviso general.
- Acciones destructivas: diálogo que no se cierra hasta que el servidor acepta.
- Tabla en escritorio y tarjetas en pantallas pequeñas; el servidor pagina y ordena.
- La vista de la lista vive en la URL: recargar o compartir conserva filtros, orden y página.
- Los botones que el rol no puede usar **no se ofrecen**.
- Tema claro y oscuro solo con tokens. Todo en español, también fechas y números.

### Pruebas del front

Datos y estados · por rol · filtros, orden, paginación y URL · alta y edición (cuerpo exacto enviado, errores en
su campo) · acciones y diálogos · invalidación tras mutar · títulos · vista compacta · integración con las rutas.

## 6. Integración

| | Entrega el constructor | Conecta el orquestador |
|---|---|---|
| Backend | El paquete con sus firmas; propone la línea de `app` | UNA línea en la lista de módulos |
| Datos | Migraciones de su rango + OpenAPI | Semillas y esquema de pruebas |
| Frontend | `index.ts` con sus rutas; propone la entrada de menú | UNA entrada en la lista de módulos |
| Docs | Informe | Sección en `docs/contrato.md` + entrada en `docs/mapa/` y fila en `docs/mapa.md` |

## 7. Propiedad de archivos

| Puede crear y editar | Congelado (se pide en el informe) |
|---|---|
| `api/internal/<modulo>/**` | Paquetes compartidos, `app`, `cmd` |
| `api/migrations/NN*.sql` de su rango | Migraciones de otros rangos |
| `api/openapi/<modulo>.yaml` | OpenAPI de otros módulos, `go.mod` |
| `web/src/features/<modulo>/**` | `web/src/{app,components,lib,test}/**`, configuración |
| | `docker/**`, `scripts/**`, `docs/**` |

## 8. Informe del constructor

```
## Informe — <módulo> (<api | web>)
Hecho.        Punto por punto del contrato del módulo.
Archivos.     Creados o editados.
Pruebas.      Comando y resultado LITERAL + tabla de mutaciones.
Decisiones.   Lo que resolviste tú y por qué.
Pendientes.   Lo que no llegaste a hacer o dudas abiertas.
Cambios solicitados a lo congelado.
```

## 9. Revisión

El revisor no escribe código de producto: ejecuta, ataca (escalada de privilegios, acceso a recursos ajenos,
inyección, filtración, concurrencia) y dictamina `APROBADO`, `APROBADO CON OBSERVACIONES` o `RECHAZADO`, con
defectos numerados (archivo, línea, qué pasa, cómo reproducirlo).

Los defectos se analizan **todos juntos**, se corrigen y se ejecuta **una sola vez**. Por cada defecto, una
prueba de regresión que falla con el código anterior.

## 10. Qué NO hacer

- Editar archivos congelados, ni una línea «para ver que funciona».
- `npm install`, `npm update`, `npx shadcn add`, `go get`.
- Copiar al módulo lo que ya es compartido.
- `git push`, cambiar de rama, `git stash`.
- Datos reales. Co-autor en commits.
- Desactivar reglas de lint, debilitar o borrar pruebas.
- SQL armado con texto.
- Editar una migración aplicada.
- Inventar un permiso, un código de error o un comportamiento que el contrato no define.

## Anexo: API real de la fundación

Lo que un módulo usa de los paquetes compartidos. Nombres exactos; ante cualquier duda, manda el código.
Módulo Go: `bingo-web.local/api` (primera línea de `api/go.mod`).

### Backend

| Paquete | Lo que usa un módulo |
|---|---|
| `config` | `Config` (`HTTPAddr`, `DBDSN`, `CookieSecure`, `TrustedProxies`, `SesionInactividad`, `SesionAbsoluta`, `LoginMaxFallosIP`, `LoginMaxFallosCorreoIP`, `LoginMaxFallosCorreo`, `LoginVentana`). Solo `config` lee el entorno |
| `httpx` | `JSON`, `Error`, `ErrorValidacion`, `ErrorReintento`, `NoAutenticado`, `SinPermiso`, `NoEncontrado`, `ErrorInterno`, `DecodeJSON`, `IDDeRuta`, `ClientIP`, `RequestIDFrom`, `Middleware`, `Chain` |
| `auth` | `Principal`, `PrincipalDe(ctx)`, `ContextoConPrincipal`, `Middlewares{Autenticado, ConPermiso(p)}`, `Authenticator`, `SessionRevoker`, `ErrNoAutenticado`, `SinSesiones` (solo hasta que exista el login) |
| `authz` | `Rol` (`RolAdministrador`, `RolOperador`), `Permiso` (`PermUsuariosGestionar`, `PermAuditoriaVer`), `Rol.Tiene`, `Rol.Permisos`, `Rol.Valido`, `Rol.Nombre`, `Roles`, `Todos`, `Conocido`. «gestionar» implica «ver» |
| `password` | `Hash`, `Verify`, `ValidarNueva(clave, correo)`, `ErrClave`, `Cost` (las pruebas lo bajan) |
| `dbx` | `ConTx` / `UnaTx` (READ COMMITTED, reintento ante `40P01`/`40001`), `EsClaveDuplicada`, `EsViolacionClaveForanea`, `EsInterbloqueo`, `NuevaUnicidad(db, "bingo-web:<modulo>:unicidad").Con(ctx, fn)`, `ErrBloqueoOcupado`, `LeerPaginacion`, `PaginacionValida`, `Desplazamiento`, `NuevaPagina`, `Pagina[T]`, `EscaparLike` (con `ESCAPE '!'`), `NuevoLimitador`, `Consultador`, `Iniciador` |
| `auditoria` | `Registrar(ctx, tx, Evento{ActorID, Accion, ObjetivoTipo, ObjetivoID, Detalle, IP})` solo dentro de la transacción; `Cambio{Antes, Despues}`; `Historial(ctx, q, tipo, id, page, pageSize)`; rechaza detalles con campos de nombre sensible |
| `app` | `Modulo` (`Register(mux, mw)`); un módulo nuevo es **una línea** en `modulos()` de `app.go` |
| `migrate` / `migrations` | Un archivo `NNNN_<nombre>.sql` en `api/migrations/`, sin `BEGIN`/`COMMIT`; nunca se edita uno aplicado |
| `testsupport` | `NuevaBD(t)` / `NuevaBDConDSN(t)`: base PostgreSQL nueva y migrada por prueba, clonada de una plantilla |
| `archtest` | Falla si el SQL de producción no es constante; no se exenta ningún paquete de negocio |

### Frontend

| Dónde | Lo que usa un módulo |
|---|---|
| `src/app/modulos.tsx` | Una entrada en `MODULOS` (ruta, etiqueta, icono, permiso, sección, rutas): sale la ruta protegida y el menú |
| `src/features/auth/contract.ts` | `Me`, `useAuth`, `tienePermiso` |
| `src/lib/api.ts` | Cliente con cookie y cabecera CSRF; `ApiError` (`status`, `codigo`, `mensaje`, `campos`, `extra`); `mensajeDeError` |
| `src/lib/errores.ts` | `aplicarErrorDeServidor(error, formulario, {campos, alias, porCodigo})`, `textoDeError` |
| `src/lib/listas.ts`, `tabla.ts`, `uso.ts`, `formato.ts` | Estado de listas en la URL, tablas, «en uso», fechas y números en `es` (hora de Ecuador) |
| `src/lib/useTituloDeDocumento.ts` | `useTituloDeDocumento('<Pantalla>')` en cada pantalla |
| `src/components/` | Las piezas de `docs/interfaz.md` sección 4 (no se copian a un módulo) |
| `src/test/` | `renderConAplicacion(ui, {usuario, ruta})`, `server.use(...)` de MSW, `meAdministrador`, `meOperador`, `crearMe` |

Comprobaciones: `bash scripts/test-api.sh` (backend) y, en `web/`, `npm run typecheck && npm run lint && npx vitest
run && npm run build`. En el PC no hay Go ni Node: todo corre en contenedores (`golang:1.27-alpine`, `node:24-alpine`).
