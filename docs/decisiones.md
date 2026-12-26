# Decisiones de bingo-web

Lo que decidió el dueño del sistema. **Manda** sobre el contrato, las especificaciones y la guía.

## Decisiones vigentes

| N.º | Fecha | Decisión | Motivo | Afecta a |
|---|---|---|---|---|
| 1 | 2026-12-24 | Se rehace el programa antiguo en web, desde cero y mejorado | El original es de escritorio, sin código fuente y depende de Excel | Todo |
| 2 | 2026-12-24 | Todo corre en Docker | Orden del dueño | `despliegue/` |

## Criterios tomados al construir (el dueño puede cambiarlos)

| Fecha | Criterio | Motivo |
|---|---|---|
| 2026-12-24 | Dos cartones con los mismos números por columna, aunque en otro orden, cuentan como repetidos | Con tabla llena ganarían a la vez |
| 2026-12-24 | Con hojas generadas no se cambian tablas, figuras ni número inicial | Ya están impresas; se duplica el bingo |
| 2026-12-25 | Un bingo se elimina directamente desde la lista; con hojas avisa de lo que se pierde, sin pedir el título; nunca durante una jugada | Pedido del dueño: escribir el título era demasiado |
| 2026-12-24 | PDF A4 hecho en el servidor sin librería externa | Sin dependencias nuevas |
| 2026-12-24 | El Operador gestiona bingos; solo el Administrador gestionará usuarios | Mínimo privilegio |
| 2026-12-25 | Teléfono opcional y no único | Como en la plantilla; no se usa para entrar |
| 2026-12-25 | Los intentos rechazados por el límite de intentos no se guardan uno a uno en accesos | Un ataque llenaría la base; sí quedan los fallos que lo provocaron |
| 2026-12-25 | En la cuenta propia no se ofrece fijar la clave: se cambia en «Mi perfil» | Ahí se pide la clave actual |
| 2026-12-25 | Los números cantados no se auditan uno a uno: la serie entera queda al cerrar la partida; anular uno sí se audita | La partida ya los guarda en orden |
| 2026-12-25 | Al iniciar una jugada se eligen las tablas y las hojas que entran (por defecto, todas); lo de fuera no cuenta ni gana | Pedido del dueño; permite jugar solo con las vendidas |
| 2026-12-25 | «Cómo va la jugada» no sale en la pantalla del público | Anunciaría al ganador antes de que cante |
| 2026-12-25 | Con un ganador anotado no se anula el último número: primero se quita el ganador | Dejaría un premio sin cartón completo |
| 2026-12-25 | Se comprueba por el número impreso; en pantalla sale el código que debe llevar la hoja | Pedido del dueño; el código delata una copia con el número cambiado |
| 2026-12-25 | Con números iguales, las tablas de una hoja son la misma; entre hojas no se repite ninguna | Pedido del dueño: una hoja para varias jugadas |
| 2026-12-25 | Los roles se crean desde la web; administrar usuarios y roles sigue siendo solo del Administrador | Pedido del dueño; así nadie puede ampliarse sus propios permisos |
| 2026-12-25 | Eliminar bingos y dirigir la jugada son permisos aparte de editar | Permite un rol que solo canta |
| 2026-12-25 | Quien puede ver un bingo puede imprimir cualquiera de sus hojas: el premio se entrega contra la hoja original | Revisión de seguridad; el QR prueba que la hoja existe, no quién la compró |
| 2026-12-25 | El orden, el ancho y las columnas ocultas se guardan en el navegador, no en la cuenta | Preferencia de cada equipo; no necesita servidor |
| 2026-12-25 | El servidor, y no la API, consulta el repositorio y actualiza; la API solo deja un pedido | La credencial de git y los privilegios nunca entran en la aplicación web |
| 2026-12-25 | Actualizar pide un aviso y un clic, sin escribir la versión | Mismo criterio que al eliminar un bingo |
| 2026-12-25 | Al cambiar de versión se hace un segundo volcado con el sistema detenido | Lo escrito mientras se construye no se pierde si hay que volver atrás |
| 2026-12-25 | Las líneas de las tablas son siempre negras, no del color del bingo | Pedido del dueño; con un color blanco desaparecía el borde |
| 2026-12-25 | El centro se elige en «Casilla del centro» (texto o número) y vale con cualquier figura | Pedido del dueño: escondido en la lista de figuras no se encontraba. Se guarda en la propia máscara, sin columna nueva |
| 2026-12-26 | `install.sh` instala la última versión publicada y, si ya hay instalación, no cambia de versión | Actualizar siempre pasa por `actualizar.sh`, que respalda y sabe volver atrás |
| 2026-12-26 | Cada jugada se gana con tabla llena, quina (línea horizontal, vertical o diagonal), cruz o bingo loco (quien tenga los 5 primeros números que salgan; si nadie, se sigue con quina o llena, lo que se elija al empezar) | Pedido del dueño. El centro libre no cuenta en el bingo loco ni en la quina: las líneas que pasan por él no valen (corrección del dueño); con número en el centro valen todas. En la cruz, el centro libre va marcado |
| 2026-12-26 | «Terminar el bingo» acaba sin jugar todas las tablas y se puede continuar | Pedido del dueño; no es archivar: el bingo sigue en la lista |
| 2026-12-26 | El tablero vive en `/jugar/{id}`; el enlace del QR (`/eventos/{id}/juego`) lleva allí | Pedido del dueño: volver debe llevar a «Iniciar jugada» |
| 2026-12-26 | Al completarse una tabla, quien dirige ve cuál es y decide si sale en la pantalla del público | Pedido del dueño. Mostrarla es anotarla como ganadora; quitarla la borra de las dos partes |
| 2026-12-26 | Cada tabla se numera «hoja-tabla» (00012-2) | Pedido del dueño. Sale del número de hoja: no se guarda nada y sirve también para lo ya generado |
| 2026-12-26 | El rótulo «Tabla 1», «Tabla 2»… es opcional en cada bingo; sin él, la hoja es «Tabla N.º 00012» y en el juego sus partes se llaman cuadros | Pedido del dueño: muchas veces las 4 jugadas de la hoja son una sola tabla |
| 2026-12-26 | En el juego la tabla ganadora se dice en entero («¡BINGO GANADOR! Tabla 2»); el papel conserva los ceros | Pedido del dueño: se lee y se canta mejor |
| 2026-12-26 | El QR de las hojas es opcional en cada bingo; por defecto se imprime | Pedido del dueño. Se puede cambiar con hojas ya generadas: es solo aspecto |
| 2026-12-26 | Una instalación nueva trae bingos de plantilla | Pedido del dueño. Son bingos normales, no un tipo aparte; solo se añaden los que falten y al actualizar no se cargan solos |
| 2026-12-26 | Solo se cree la dirección que manda el proxy: la puerta de enlace de la red de Docker y lo que diga `PROXY_CONFIABLE`; la API, solo su propia red | Con `172.16.0.0/12` un cliente de esa red podía falsear su dirección, y en accesos salía la del contenedor |
| 2026-12-26 | Las imágenes las construye GitHub al publicar la versión y el servidor las descarga; en `/root/bingo-web` solo se ve `despliegue/` | Pedido del dueño: menos carpetas, menos carga al actualizar y el mismo paquete para todos. Git sigue decidiendo qué versión vale; la imagen debe llevar el commit de la etiqueta. Solo x86_64 |
| 2026-12-26 | El repositorio es público | Decisión del dueño, para instalar con una línea; historial revisado antes: sin claves ni datos reales |

## Fuera de alcance por ahora

| Fecha | Qué no se hace | Motivo |
|---|---|---|
| 2026-12-24 | Venta y juego en línea por dinero | Requiere revisar antes la normativa de juegos de azar |
