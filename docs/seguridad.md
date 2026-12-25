# Seguridad de bingo-web

Especificación **fija**: así se maneja siempre la seguridad. No depende del módulo ni del cliente.
Lo que aquí dice «Fijo» no se cambia sin una decisión del dueño en `docs/decisiones.md`.

Reparto: este documento dice **qué** se exige; `docs/qa.md` dice **cómo se comprueba**; `docs/modulos/usuarios.md`
detalla login y sesión; `docs/registros.md`, lo que se registra; `docs/despliegue.md`, el servidor.

## 1. Principios

1. **El servidor decide.** La interfaz nunca es una barrera de seguridad.
2. **Mínimo privilegio.** Se parte de que solo el Administrador puede, y se abre lo justo.
3. **Defensa en profundidad.** El permiso se comprueba en la ruta y otra vez en el servicio.
4. **Nada secreto sale.** Ni en respuestas, ni en errores, ni en registros, ni en git.
5. **Un fallo silencioso es peor que uno visible.** Lo que no se puede comprobar no se da por bueno.
6. **La severidad se calibra por alcance real**: desde dónde se llega de verdad.

## 2. Identidad y acceso

| Tema | Regla |
|---|---|
| Claves | bcrypt coste 12; nunca en texto plano, nunca reversibles |
| Login | Respuesta y tiempo idénticos exista o no la cuenta; límites por par correo + IP |
| Sesión | Token aleatorio de 32 bytes; en la base solo su SHA-256; se rota al entrar |
| Cookie | `HttpOnly`, `Secure`, `SameSite=Lax` |
| Caducidad | Por inactividad y absoluta; se invalida si el usuario se desactiva |
| Actor | Sale siempre de la sesión, nunca de la URL ni del cuerpo |
| Permisos | `recurso:accion`, catálogo en código; ruta **y** servicio |
| Recursos propios | No reciben id del cliente: no hay forma de pedir lo ajeno |
| Rutas públicas | Solo login, logout y `/healthz`; todo lo demás exige sesión |
| Cuentas por defecto | Ninguna con clave conocida |

## 3. Peticiones

| Tema | Regla |
|---|---|
| CSRF | Toda petición que modifica exige `X-Requested-With: bingo-web` |
| Entrada | Solo JSON; cuerpo máximo 1 MiB; campos desconocidos se rechazan |
| Structs de entrada | Una por operación, nunca la de respuesta (evita colar campos como `rol` o `clave`) |
| Ids | Enteros positivos canónicos que quepan en la columna; lo demás, 404 sin efectos |
| Errores | Formato único; el 500 es genérico y su detalle solo va al registro |
| Límite de ritmo | En el proxy para el login; en la aplicación para lo que sea un oráculo o escriba sin tope |
| Subida de archivos | Tipo comprobado por contenido, tamaño máximo, nombre generado por el servidor, fuera de la raíz web |

Cabeceras que pone la **API** en toda respuesta (`httpx.CabecerasSeguridad`):

| Cabecera | Valor |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `no-referrer` |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` (una API solo devuelve JSON) |
| `Cache-Control` | `no-store` |

Cabeceras que pone el **proxy** que sirve la interfaz:

| Cabecera | Valor |
|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `Content-Security-Policy` | Solo el propio origen; sin scripts en línea |
| `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` | Como en la API (`Referrer-Policy: same-origin`) |

## 4. Datos

| Tema | Regla |
|---|---|
| SQL | Siempre constante y parametrizado; una prueba (`archtest`) lo hace cumplir |
| Columnas | Lista explícita; nunca `SELECT *`; sin columnas secretas en lo que se devuelve |
| Búsqueda | Comodines escapados; se buscan como texto |
| Orden y filtros | Lista blanca; nunca se concatena una columna |
| Transacciones | Lo que cambia varias tablas va en una sola |
| Dinero | Decimal exacto, nunca coma flotante |
| Texto que se mostrará | Se escapa al pintar; si otro sistema lo pinta sin escapar, se rechazan `<` y `>` al guardar |
| Datos personales | Solo los necesarios; no salen en registros; copias reales solo en entornos cerrados y se borran al terminar |
| Borrado | Nunca en cascada sin que la persona haya visto qué se borra |

## 5. Secretos

| Dónde | Regla |
|---|---|
| Git | Nunca: ni `.env`, ni claves, ni volcados, ni IPs o nombres reales. Tampoco en el historial |
| Servidor | `.env` y `secrets/` con permisos `600`, dueño root |
| Aplicación | Solo `config` lee variables de entorno |
| Respuestas y registros | Los tipos de respuesta no tienen campo para secretos; una prueba con valores centinela lo vigila |
| Credenciales de terceros | Cifradas o en secretos donde se usan; con hash donde solo se verifican |
| Memoria y documentos | Las claves no se escriben en notas ni en el repo; se dice dónde están |
| Rotación | Si un secreto llegó a git o a un chat, se rota |

## 6. Contenedores y servidor

| Tema | Regla |
|---|---|
| Base de datos | Sin puerto publicado; solo la red interna de Compose |
| API | Escucha en `127.0.0.1`; sale por el proxy con HTTPS |
| Contenedores | Usuario sin privilegios, sistema de archivos de solo lectura donde se pueda, sin capacidades de más |
| Imágenes | Con versión fijada, nunca `latest` |
| SSH | Solo clave pública |
| Firewall | UFW con denegación por defecto; reglas del servicio y `enable` en un solo paso |
| Docker y UFW | Lo que publica Docker se controla en `DOCKER-USER`, no solo en UFW |
| Privilegios | La aplicación web **nunca** corre como root ni llama a `sudo` (ver `docs/modulos/actualizacion.md`) |
| Respaldo | `tar.gz` en `/root/backups/` antes de tocar firewall, `sshd_config`, base o configuración |

## 7. Dependencias

- Pila fija (`PILA.md`): ninguna dependencia nueva sin autorización.
- Lockfiles en git; en un árbol de trabajo solo `npm ci`.
- Antes de subir una versión: leer el changelog oficial y anotar el impacto.
- Sin CDN: todo lo que carga el navegador sale del propio origen.

## 8. Lo que todo módulo debe cumplir

- [ ] Cada ruta declara su permiso; ninguna queda pública por olvido.
- [ ] El servicio vuelve a comprobar el permiso.
- [ ] Matriz ruta × rol × sin sesión probada; lo denegado no cambia nada.
- [ ] Prueba de no filtración con valores centinela, incluido un 500 real.
- [ ] Entrada hostil probada.
- [ ] Lo que cambia datos se audita (`docs/registros.md`).
- [ ] Sin SQL armado con texto.
- [ ] Sin datos reales en código ni pruebas.

## 9. Revisión de seguridad

| Cuándo | Qué |
|---|---|
| Cada módulo N3 o N4 | Revisión adversaria (`docs/qa.md`, sección 5) |
| Antes del primer push | Buscar secretos y datos reales en el árbol y en el historial |
| Antes de un servidor | Puertos realmente abiertos, comprobados desde fuera |
| Tras cada despliegue | Que el registro no tenga errores repetidos ni secretos |

Al reportar un hallazgo de permisos de archivo: comprobar el tipo y la cadena de directorios antes de llamarlo
hallazgo (un enlace con 777 es normal; un 644 bajo un directorio 750 no se alcanza).

## 10. Incidente

1. No borrar ni «limpiar» nada: primero se conserva la evidencia.
2. Analizar todo y tener la vuelta atrás lista **antes** de ejecutar.
3. No eliminar cuentas ni credenciales sin verificar para qué sirven.
4. Avisar al dueño con lo que se sabe y lo que no.
5. Lo aprendido va a `docs/trampas.md` y a la memoria.

## 11. Decisiones propias de bingo-web

| Tema | Decisión | Fecha |
|---|---|---|
| Desde dónde se accede (internet o red privada) | <…> | <…> |
| Segundo factor | <no, salvo decisión> | <…> |
| Retención de datos personales | <…> | <…> |
