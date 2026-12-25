# Módulo: Usuarios (con Login, sesión, perfil y roles)

Especificación **fija**: así se hace siempre el apartado de usuarios en bingo-web. Es el módulo de referencia;
los demás módulos imitan su estructura, sus pruebas y sus pantallas.

Lo marcado como **Fijo** no se cambia sin una decisión del dueño anotada en `docs/decisiones.md`.
Lo marcado como **Ajustable** trae un valor por defecto que se confirma en `docs/cuestionario.md`.

| | |
|---|---|
| Nombre en código | `auth` (login y sesión) · `usuarios` (gestión y perfil) |
| Ruta base del front | `/login` · `/usuarios` · `/perfil` |
| Rango de migraciones | `0100`–`0199` (login) · `0200`–`0299` (usuarios) |
| Nivel de riesgo | Alto (N3): autenticación y permisos |
| Depende de | La fundación |

## 1. Reglas fijas

1. **Solo el Administrador gestiona usuarios**: crear, editar, cambiar rol, desactivar, restaurar y fijar clave.
2. **Nunca queda el sistema sin un administrador activo**: no se puede degradar ni desactivar al último.
3. **Nadie se desactiva a sí mismo.**
4. **Un usuario no se borra**: «eliminar» es desactivar, y se puede restaurar.
5. **Correo único** entre todos los usuarios, activos o no, sin distinguir mayúsculas.
6. **Nunca sale una clave, un token ni un hash** en una respuesta, un error o un log. El tipo de respuesta no
   tiene campo para ellos.
7. **El login no dice qué falló**: correo inexistente, clave incorrecta y usuario inactivo dan la misma
   respuesta y tardan lo mismo.
8. **El actor sale siempre de la sesión**, nunca de la URL ni del cuerpo.
9. **El permiso se comprueba en la ruta y en el servicio.**
10. **Toda acción de gestión se audita**, sin secretos, en la misma transacción que el cambio.
11. **Desactivar, restaurar y cambiar clave cierran sesiones** de ese usuario.
12. **Cada persona edita solo su propio perfil**, y de él solo los datos personales: nunca su rol ni su estado.

## 2. Roles y permisos

| Rol | Id | Fijo |
|---|---|---|
| Administrador | 1 | Sí: acceso total, existe siempre |
| Operador | 2 | Viene creado; se puede cambiar o eliminar |
| Los que cree el Administrador | 3 en adelante | — |

| Permiso | Quién | Qué permite |
|---|---|---|
| `usuarios:gestionar` | Solo Administrador | Toda la gestión de usuarios y ver roles con sus permisos |
| (sesión iniciada) | Cualquiera | Su propio perfil y su propia clave |

- Los permisos son código (`authz`); los roles son datos (tabla `roles`) que crea y edita el Administrador.
- El rol Administrador es fijo: tiene todos los permisos, no se edita ni se elimina.
- `usuarios:gestionar` no se puede dar a otro rol: quien lo tuviera podría darse los demás. Se ignora aunque esté en la base.
- Los permisos se leen en cada petición: un cambio en el rol vale enseguida, sin cerrar sesiones.
- Cualquier acción sobre un recurso implica su `:ver`.
- No se declara un permiso que ninguna ruta aplique.
- Una cuenta no puede quedar sin rol: lo impide la clave foránea.

## 3. Datos del usuario

| Campo | Regla | Nota |
|---|---|---|
| `nombre`, `apellido` | Obligatorios, 1 a 100 caracteres tras recortar | Sin caracteres de control |
| `correo` | Obligatorio, formato válido, máximo 100, se guarda en minúsculas, único | Solo ASCII |
| `telefono` | Ajustable: obligatorio, 7 a 10 dígitos, único | Según el país del sistema |
| `direccion` | Ajustable: opcional, máximo 255 | — |
| `rol` | Uno de los de la tabla `roles` | — |
| `activo` | Verdadero o falso | No se edita directamente: desactivar y restaurar |
| `clave` | Mínimo 10 caracteres, máximo 72 bytes; no puede ser igual al correo | Solo entra; nunca sale |
| `creado_en` | La pone el servidor, en UTC | — |

Respuesta del usuario (forma exacta):

```json
{ "id": 7, "nombre": "Ana", "apellido": "Pérez", "correo": "ana@ejemplo.test",
  "telefono": "0990000001", "direccion": "Calle 1 y Calle 2",
  "rol": 2, "rol_nombre": "<rol>", "activo": true, "creado_en": "2026-01-01T00:00:00Z" }
```

Tablas:

| Tabla | Para qué | Nota |
|---|---|---|
| `usuarios` | Las cuentas | Índice único en `correo` (y en `telefono` si es único) |
| `sesiones` | Sesiones abiertas | Solo se guarda el SHA-256 del token |
| `accesos` | Intentos de login | Alimenta los límites; con purga |
| `auditoria` | Quién cambió qué | Compartida por todos los módulos; sin clave foránea a `usuarios` |

## 4. Login y sesión

### `POST /api/auth/login`

Entrada: `{ "correo": "…", "clave": "…" }`.

| Resultado | Respuesta |
|---|---|
| Éxito | 200 `{ "usuario": Me }` + cookie de sesión |
| Faltan datos o JSON roto | 400 `solicitud_invalida` o 422 `validacion` |
| Correo inexistente, clave incorrecta o usuario inactivo | 401 `credenciales_invalidas`: «Correo o contraseña incorrectos.» |
| Demasiados intentos | 429 `demasiados_intentos` + `Retry-After` |
| Servidor saturado calculando claves | 503 `servidor_ocupado` |

Requisitos fijos:

1. **Mensaje y comportamiento idénticos** en los tres casos de 401.
2. **Tiempo uniforme**: cada intento hace el trabajo de bcrypt del coste configurado, exista o no la cuenta
   (se compara contra un hash falso).
3. **La sesión se rota**: cada login correcto crea una sesión nueva; si la petición traía una válida, se revoca.
4. **El intento se reserva antes de comprobar la clave**, para que una ráfaga simultánea no esquive el límite.
5. Los intentos con correos inexistentes también cuentan, con respuesta idéntica.
6. Una cola acotada de cálculos de bcrypt: si se llena, 503 en vez de encolar.
7. El login nunca modifica la clave guardada.

Límites de intentos (Ajustable; ventana de 15 minutos):

| Regla | Valor por defecto | Por qué |
|---|---|---|
| Fallos desde la misma IP | 20 | Frena el barrido de cuentas |
| Fallos del mismo correo desde la misma IP | 10 | Frena la fuerza bruta a una cuenta |
| Fallos del mismo correo desde cualquier IP | 50 | Tope global |

Se cuenta por **par correo + IP** y no solo por correo: así un tercero no puede bloquear la cuenta de otra
persona. Las direcciones IPv6 se agrupan por prefijo /64. La IP sale de los proxies de confianza configurados,
nunca de `X-Forwarded-For` sin más.

### `POST /api/auth/logout`

Revoca la sesión actual y borra la cookie. **204**, haya o no sesión; 500 si no se pudo revocar: la sesión sigue
viva y la pantalla lo avisa.

### `GET /api/auth/me`

200 `{ "usuario": Me }` o 401 `no_autenticado`.

```json
{ "id": 7, "nombre": "Ana", "apellido": "Pérez", "correo": "ana@ejemplo.test",
  "rol": 1, "rol_nombre": "Administrador", "permisos": ["usuarios:gestionar"] }
```

`permisos` va ordenado por texto. La interfaz decide qué ofrecer con esta lista; el servidor vuelve a comprobar.

### Sesión

| Aspecto | Regla | |
|---|---|---|
| Token | 32 bytes aleatorios, en base64url en la cookie | Fijo |
| En la base | Solo su SHA-256 | Fijo |
| Cookie | `bingo-web_sid`, `HttpOnly`, `Secure`, `SameSite=Lax` | Fijo |
| Inactividad | 8 horas | Ajustable |
| Duración absoluta | 24 horas | Ajustable |
| Último uso | Se actualiza como máximo una vez por minuto | Fijo |
| Validez | No revocada, no caducada **y el usuario sigue activo** | Fijo |
| Rol | Se lee de la base en cada petición, no de una copia | Fijo |
| Purga | Sesiones 7 días · accesos 90 días | Ajustable |

Protección de las peticiones que modifican: cabecera `X-Requested-With: bingo-web`.
Delante de la API, el proxy limita el login a 5 peticiones por segundo por IP (Ajustable).

## 5. Rutas de usuarios

Todas exigen sesión. Las de gestión exigen `usuarios:gestionar`.

| Método y ruta | Qué hace | Respuesta |
|---|---|---|
| `GET /api/usuarios` | Lista paginada. Filtros: `estado=activos` (defecto), `inactivos`, `todos`; `q` busca en nombre, apellido, correo y teléfono; `rol`; `orden=nombre`, `correo`, `rol`, `creado_en`; `dir` | 200 página |
| `POST /api/usuarios` | Crea, con clave inicial | 201 usuario + `Location` |
| `GET /api/usuarios/{id}` | Detalle | 200 · 404 |
| `PUT /api/usuarios/{id}` | Edita datos y rol. **No la clave** | 200 usuario |
| `POST /api/usuarios/{id}/desactivar` | Desactiva y revoca sus sesiones | 200 usuario (idempotente) |
| `POST /api/usuarios/{id}/restaurar` | Activa y revoca sus sesiones | 200 usuario (idempotente) |
| `POST /api/usuarios/{id}/clave` | El administrador fija una clave: `{ "clave" }`. Revoca sus sesiones | 204 |
| `GET /api/usuarios/{id}/historial` | Eventos de auditoría de ese usuario, paginado | 200 página |
| `GET /api/roles` | Roles con `permisos`, `fijo` y `usuarios` (cuentas que lo tienen) | 200 `{ "items": [] }` |
| `POST /api/roles` · `PUT /api/roles/{id}` | Crea o edita: `{ "nombre", "permisos" }` | 201 · 200 rol |
| `DELETE /api/roles/{id}` | Elimina un rol que nadie tiene | 204 · 409 |
| `GET /api/perfil` | El propio usuario | 200 usuario |
| `PUT /api/perfil` | Edita **solo** nombre, apellido, teléfono y dirección | 200 usuario |
| `POST /api/perfil/clave` | `{ "clave_actual", "clave_nueva" }`. Revoca **las otras** sesiones | 204 |

No existe `DELETE /api/usuarios/{id}`.

## 6. Reglas de negocio

| N.º | Regla | Respuesta si se incumple |
|---|---|---|
| 1 | Correo repetido (al editar, sin contar al propio usuario) | 409 `correo_duplicado` |
| 2 | Teléfono repetido, si es único | 409 `telefono_duplicado` |
| 3 | Degradar o desactivar al último administrador activo | 409 `ultimo_administrador` |
| 4 | Desactivarse a uno mismo | 409 `auto_desactivacion` |
| 5 | Clave actual incorrecta al cambiar la propia | **422** con `campos.clave_actual` (nunca 401 ni 403: la interfaz lo confundiría con una sesión caída) |
| 6 | Clave nueva que no cumple las reglas | 422 con `campos.clave` o `campos.clave_nueva` |
| 7 | Más de 10 intentos de cambiar la propia clave en 15 minutos | 429 `demasiados_intentos` |
| 8 | Más de 20 ediciones del propio perfil en una hora | 429 `demasiados_intentos` |
| 9 | Nombre de rol repetido, sin distinguir mayúsculas | 409 `rol_duplicado` |
| 10 | Eliminar un rol con cuentas, activas o no | 409 `rol_en_uso` |
| 11 | Cambiar o eliminar el rol Administrador | 409 `rol_fijo` |

Detalles fijos:

- Los 422 de formato no gastan cupo de los límites; el cupo se cuenta **antes** de actuar.
- Cambiar de rol **no** cierra sesiones (el rol se lee en cada petición). Desactivar, restaurar, fijar clave y
  cambiar la propia clave **sí**.
- Restaurar también cierra sesiones: una sesión antigua no debe «revivir» sin que su dueño vuelva a entrar.
- Si el administrador se fija la clave a sí mismo, también se cierran sus sesiones.
- Desactivar y restaurar son idempotentes: la segunda vez responden 200, no auditan de nuevo y **repiten** el
  cierre de sesiones.
- Las sesiones se cierran **después** de confirmar la transacción (al restaurar, **antes** de activar), con un contexto que sobrevive a la cancelación.
- La regla del último administrador se decide bloqueando las filas de los administradores, siempre en el mismo
  orden, para que dos peticiones simultáneas no dejen cero.
- El hash de la clave se calcula **antes** de tomar bloqueos, nunca dentro de la transacción.

## 7. Auditoría

| Acción | Cuándo |
|---|---|
| `usuario_creado` | Alta |
| `usuario_editado` | Edición con cambios (el detalle lleva antes y después de cada campo) |
| `usuario_rol_cambiado` | Cambio de rol |
| `usuario_desactivado` · `usuario_restaurado` | Solo si cambia el estado |
| `usuario_clave_fijada` | El administrador fija una clave |
| `perfil_editado` · `perfil_clave_cambiada` | El propio usuario |

Cada evento guarda quién, a quién, IP y cuándo. No se auditan lecturas, rechazos ni ediciones sin cambios.
El detalle **nunca** incluye una clave. Si no se puede auditar, no se cambia nada.

## 8. Pantallas

| Pantalla | Ruta | Qué muestra | Acciones |
|---|---|---|---|
| Login | `/login` | Correo y clave; un solo mensaje de error; aviso de espera con los segundos si hay 429 | Entrar |
| Lista | `/usuarios` | Nombre, correo, rol, estado, fecha; buscador, filtro de estado y de rol, orden | Nuevo, ver, desactivar, restaurar |
| Alta | `/usuarios/nuevo` | Datos, rol y clave inicial | Guardar |
| Detalle | `/usuarios/:id` | Datos, estado e historial | Editar, fijar clave, desactivar o restaurar |
| Perfil | `/perfil` | Datos propios | Editar, cambiar clave |
| Roles | `/usuarios/roles` | Cada rol con sus permisos y cuántas cuentas lo tienen | Crear, editar, eliminar |

Reglas fijas de estas pantallas:

- Quien no tiene `usuarios:gestionar` no ve el módulo en el menú ni llega por URL.
- En la propia fila no se ofrece «Desactivar».
- Desactivar, restaurar y fijar clave piden confirmación en un diálogo que no se cierra hasta que el servidor acepta.
- Los campos de clave usan `autocomplete="new-password"`; los datos de otra persona, `off`.
- Una clave nunca se guarda en caché ni se conserva tras enviarla.
- Si la sesión cae, cualquier pantalla lleva a `/login` y vuelve a donde estaba al entrar.
- Lo demás, según `docs/interfaz.md`: tabla y tarjetas, estados de carga, vacío y error, URL con el estado de la lista.

## 9. Pruebas propias del módulo

Además de las obligatorias de `docs/guia-modulo.md`:

1. Un rol que no es Administrador no puede crear usuarios ni cambiar roles (ni crearse un administrador).
2. Doce desactivaciones simultáneas de administradores: nunca quedan cero activos.
3. Doce altas simultáneas con el mismo correo: exactamente una se crea.
4. Correo inexistente, clave incorrecta y usuario inactivo dan respuestas idénticas, byte a byte.
5. Los límites de login se cumplen bajo una ráfaga simultánea.
6. Tras desactivar a un usuario, su sesión deja de valer en la siguiente petición.
7. Tras restaurarlo, una sesión anterior no vuelve a valer.
8. Valor centinela en la columna de la clave: no aparece en ninguna respuesta ni en el log, tampoco en un 500.
9. Un `PUT` de usuario con un campo `clave` da 400 (no se puede colar la clave por la edición).
10. `PUT /api/perfil` con `rol` o `activo` en el cuerpo da 400.
11. Si falla la auditoría, el usuario no cambia.
12. Si falla el cierre de sesiones tras confirmar: 500, el cambio queda hecho y reintentar lo completa.

Mutaciones obligatorias: quitar el permiso de una ruta, quitar la comprobación del servicio, quitar el bloqueo
de los administradores, devolver la columna de la clave, quitar el cierre de sesiones, quitar la auditoría.

## 10. Usuario inicial

- La instalación crea **un** administrador con una clave aleatoria que se muestra una sola vez o se deja en un
  archivo de secretos fuera de git.
- En local, `admin@local.test`; su clave no se guarda en ningún archivo del repo.
- No hay cuentas por defecto con clave conocida.

## 11. Fuera de alcance

- Registro público de usuarios y recuperación de clave por correo (el administrador fija la clave).
- Segundo factor de autenticación.
- Inicio de sesión con proveedores externos.

Cualquiera de estos se añade solo con una decisión del dueño.

## 12. Preguntas para el dueño

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 1 | ¿Qué roles hay además del Administrador? | Dos del negocio | <…> |
| 2 | ¿Teléfono obligatorio y único? | Sí | <…> |
| 3 | ¿Tiempos de sesión? | 8 h de inactividad, 24 h en total | <…> |
| 4 | ¿Los usuarios pertenecen a grupos o sucursales? | No, salvo que el negocio lo pida | <…> |
| 5 | ¿Hace falta recuperación de clave por correo? | No: la fija el administrador | <…> |
