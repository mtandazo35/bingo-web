# Registros (logs) de bingo-web

Especificación **fija**: así se manejan siempre los registros. Todo sistema lleva los cuatro tipos de abajo
desde el primer módulo; no es opcional ni se deja para después.

## 1. Los cuatro registros

| Registro | Responde a | Dónde vive | Quién lo ve |
|---|---|---|---|
| **Auditoría** | ¿Quién cambió qué, a quién, desde dónde y cuándo? | Tabla `auditoria` | Administrador, en pantalla |
| **Accesos** | ¿Quién entró o intentó entrar? | Tabla `accesos` | Administrador, en pantalla |
| **Técnico** | ¿Qué hizo el servidor y qué falló? | Salida estándar del contenedor | Quien administra el servidor |
| **Actualizaciones** | ¿Qué versión se instaló, quién la pidió y cómo terminó? | Tabla `actualizaciones` + archivo | Administrador, en pantalla |

No se mezclan: la auditoría no es un registro técnico y el técnico no sustituye a la auditoría.

## 2. Auditoría

**Se audita** todo lo que cambia datos de negocio:

| Dato | De dónde sale |
|---|---|
| Quién (`actor_id`) | De la sesión |
| Qué (`accion`) | Constante del módulo: `<objeto>_<participio>` (`usuario_creado`, `zona_eliminada`) |
| A quién (`objetivo_tipo`, `objetivo_id`) | El registro afectado |
| Desde dónde (`ip`) | De los proxies de confianza, nunca de `X-Forwarded-For` sin más |
| Cuándo | El servidor, en UTC |
| Detalle | JSON acotado: `{"cambios":{"campo":{"antes":…,"despues":…}}}` |

**Nunca se audita:** lecturas, rechazos (4xx), ediciones sin cambios, repeticiones idempotentes ni **ningún secreto**.

Reglas fijas:

1. Se escribe **dentro de la misma transacción** que el cambio: si no se puede auditar, no se cambia nada.
2. Una sola tabla compartida por todos los módulos.
3. Sin clave foránea al usuario: la auditoría sobrevive a que una cuenta desaparezca.
4. No se edita ni se borra desde la aplicación. No hay ruta para ello.
5. Al eliminar algo, el detalle guarda lo mínimo para reconstruirlo.
6. Cada módulo ofrece el historial de su registro: `GET /api/<recurso>/{id}/historial`.
7. Hay una pantalla general de auditoría para el Administrador, con filtros por fecha, persona, acción y objeto.

## 3. Accesos

| Qué se guarda | Nota |
|---|---|
| Correo intentado, IP, resultado y hora | De cada intento de login, correcto o no |
| Cierre de sesión y sesión revocada | Con su motivo; no cuentan para los límites de intentos |

- Los intentos con correos inexistentes también se guardan.
- La clave tecleada **no** se guarda nunca, ni siquiera fallida.
- Alimenta los límites de intentos (`docs/modulos/usuarios.md`).

## 4. Registro técnico

| Tema | Regla |
|---|---|
| Biblioteca | `log/slog` |
| Formato | JSON, una línea por evento, a la salida estándar |
| Campos fijos | `hora` (UTC), `nivel`, `mensaje`, `id_peticion`, y en peticiones: `metodo`, `ruta`, `estado`, `duracion_ms`, `usuario_id` |
| Id de petición | Uno por petición, devuelto en una cabecera y repetido en el mensaje del 500 que ve la persona |
| Ruta | El patrón (`/api/usuarios/{id}`), sin la cadena de consulta |

**Nunca aparece en el registro técnico:** cuerpos de petición o de respuesta, cadenas de consulta, cookies,
cabeceras de autorización, claves, tokens, hashes ni datos personales.

Niveles:

| Nivel | Cuándo |
|---|---|
| `ERROR` | Algo falló y alguien debe mirarlo: todo 500, fallo tras confirmar, migración que no aplica |
| `WARN` | Anómalo pero atendido: límite de intentos alcanzado, reintento por interbloqueo, bloqueo ocupado |
| `INFO` | Vida normal: arranque, migraciones aplicadas, una línea por petición |
| `DEBUG` | Apagado en producción |

Un error que se captura y se ignora **se registra igual**: un `except` o un `if err != nil` que calla convierte un
fallo en un fallo mudo.

## 5. Retención y tamaño

Un registro sin tope acaba llenando el disco, y con el disco lleno las escrituras fallan sin avisar.

| Registro | Retención por defecto | Cómo |
|---|---|---|
| Auditoría | Indefinida (Ajustable) | Sin purga automática; se declara en el OpenAPI |
| Accesos | 90 días | Purga programada |
| Sesiones caducadas | 7 días | Purga programada |
| Técnico | 10 MB × 5 archivos por contenedor | Límite del propio Docker (`max-size`, `max-file`) |
| Actualizaciones | Indefinida la tabla; los 5 últimos archivos | Rotación en el script |
| Respaldos previos a actualizar | Los 5 últimos | Rotación en el script |

- El límite de tamaño va **siempre** por tamaño, no solo por días.
- Todo estado «pendiente» tiene edad máxima y purga.
- Si se quita una regla o un destino de registros, se comprueba con datos reales dónde caen ahora.

## 6. Horas

- Se guarda en **UTC**.
- Se muestra a la persona en **hora de Ecuador**, con la zona indicada.
- En informes y mensajes, siempre hora de Ecuador.

## 7. Pantallas

| Pantalla | Permiso | Qué muestra |
|---|---|---|
| Auditoría | `auditoria:ver` (solo Administrador) | Fecha, persona, acción, objeto, IP y detalle de cambios |
| Accesos | `auditoria:ver` | Intentos de entrada con su resultado |
| Historial de un registro | El `:ver` de su módulo | Los eventos de ese registro |
| Actualizaciones | `sistema:actualizar` | Ver `docs/modulos/actualizacion.md` |

Todas de solo lectura, paginadas, con filtros en la URL y exportación a CSV si el dueño la pide.
El registro técnico **no** se muestra en la aplicación.

## 8. Pruebas obligatorias

1. Cada acción de gestión deja exactamente un evento con actor, objetivo, IP y fecha.
2. Los rechazos y las ediciones sin cambios no dejan evento.
3. Si falla la auditoría, el cambio no se hace.
4. Valores centinela en columnas sensibles: no aparecen en la auditoría ni en el registro técnico.
5. Un 500 real deja una línea `ERROR` con el id de petición y la respuesta no trae el detalle.
6. La IP auditada respeta los proxies de confianza y no se deja engañar por una cabecera falsa.
7. La purga borra lo vencido y no toca lo vigente (con reloj inyectado).

## 9. Lo que no se hace

- Registrar una línea por cada respuesta o consulta de un servicio de mucho tráfico.
- Guardar registros en una ruta temporal.
- Usar el registro técnico como fuente para una pantalla.
- Dejar un registro sin tope de tamaño.
- Escribir un secreto «solo para depurar».
