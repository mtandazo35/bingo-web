# Cuestionario de arranque de bingo-web

Preguntas y respuestas de la fase 0. Se contesta **antes** de escribir el contrato. Cada respuesta pasa a
`docs/decisiones.md` con su fecha; lo que quede sin contestar vale la recomendación y se anota como pendiente.

- **Fecha:** <AAAA-MM-DD>
- **Responde:** <dueño del sistema>
- **Pregunta:** <orquestador>

Cómo se usa: se entregan todas las preguntas juntas, en un solo paquete. No se pregunta de a una ni se
empieza a construir con el bloque 1 a medias.

## 1. Qué es y para quién

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 1.1 | ¿Qué problema resuelve el sistema, en una frase? | — | <…> |
| 1.2 | ¿Quién lo usa cada día y cuántas personas a la vez? | — | <…> |
| 1.3 | ¿Es para una sola empresa o para varias (multiempresa)? | Una sola, salvo que ya haya un segundo cliente | <…> |
| 1.4 | ¿Reemplaza a un sistema que ya existe? ¿Cuál y en qué lenguaje? | — | <…> |
| 1.5 | ¿Qué nombre lleva el repo y el producto? | — | <…> |

## 2. Alcance

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 2.1 | ¿Qué módulos tiene que tener para considerarse usable? | Login, Usuarios y los dos o tres del negocio | <…> |
| 2.2 | ¿En qué orden importan? | De menor a mayor riesgo; dinero al final | <…> |
| 2.3 | ¿Qué queda expresamente fuera? | — | <…> |
| 2.4 | ¿Hay fecha comprometida con alguien? | — | <…> |
| 2.5 | ¿Paridad exacta con el sistema viejo o se pueden corregir sus defectos? | Paridad funcional sin reproducir los defectos | <…> |

## 3. Roles y permisos

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 3.1 | ¿Qué roles existen? | Administrador más los del negocio | <…> |
| 3.2 | ¿Quién crea usuarios y cambia roles? | Solo el Administrador | <…> |
| 3.3 | ¿Qué puede ver cada rol y qué puede modificar? | Todos ven; gestiona el Administrador | <…> |
| 3.4 | ¿Hay acciones que solo una persona puede hacer (anular, eliminar, ver costos)? | Solo el Administrador | <…> |
| 3.5 | ¿Se elimina de verdad o solo se desactiva? | Desactivar siempre; eliminar solo desactivado y sin uso | <…> |

## 4. Datos

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 4.1 | ¿La base es nueva o se comparte con el sistema viejo? | Nueva | <…> |
| 4.2 | ¿Qué motor? | PostgreSQL si es nueva; el del sistema viejo si se comparte | <…> |
| 4.3 | ¿Hay datos que migrar? ¿Desde dónde y quién los limpia? | Los datos sucios los corrige su dueño | <…> |
| 4.4 | ¿Hay datos personales o sensibles (cédulas, claves de equipos, firmas)? | Tratarlos como secretos; nunca en respuestas ni logs | <…> |
| 4.5 | ¿Se puede probar con una copia de los datos reales? ¿Dónde? | Sí, en local o en una VPS cerrada que se borra al terminar | <…> |
| 4.6 | ¿Qué hay que auditar (quién cambió qué)? | Todo lo que cambia datos de negocio | <…> |
| 4.7 | ¿Cuánto tiempo se conservan auditoría, sesiones y accesos? | — | <…> |

## 5. Dinero y operaciones de riesgo

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 5.1 | ¿El sistema maneja dinero (cobros, créditos, cajas, facturas)? | Si sí: módulo propio, transacciones y revisión completa | <…> |
| 5.2 | ¿Emite comprobantes ante una entidad tributaria? | Al final, y probado contra el ambiente de pruebas oficial | <…> |
| 5.3 | ¿Habla con equipos de red o sistemas de terceros? | Solo contra un simulador; nunca un equipo real sin permiso expreso | <…> |
| 5.4 | ¿Hay pasarelas de pago, mensajería o correo? | Servicio aparte llamado por HTTP | <…> |
| 5.5 | ¿Qué operación, si sale mal, cuesta plata o corta a un cliente? | — | <…> |

## 6. Interfaz

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 6.1 | ¿Se usa en celular, en escritorio o en ambos? | Ambos: tabla en escritorio, tarjetas en celular | <…> |
| 6.2 | ¿Modo oscuro? | Sí, con interruptor | <…> |
| 6.3 | ¿Hay logo, colores o una interfaz de referencia? | — | <…> |
| 6.4 | ¿Qué se imprime o se exporta (PDF, Word, CSV, etiquetas)? | — | <…> |
| 6.5 | ¿Qué pantalla abre la persona al entrar? | Un tablero con lo que tiene pendiente | <…> |

## 7. Dónde corre

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 7.1 | ¿En qué servidor va a correr y con qué sistema? | Debian estable, Docker Compose | <…> |
| 7.2 | ¿Se accede desde internet o solo desde una red privada? | Privada o detrás de un proxy con HTTPS | <…> |
| 7.3 | ¿Con qué dominio? | — | <…> |
| 7.4 | ¿Hay servidor de pruebas? | Una VPS igual a la de producción, antes de desplegar | <…> |
| 7.5 | ¿Quién autoriza un despliegue a producción? | El dueño, con orden expresa cada vez | <…> |
| 7.6 | ¿Cómo se respalda y quién comprueba que el respaldo sirve? | Respaldo de base y código, verificado, antes de cada despliegue | <…> |

## 8. Cómo se trabaja

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 8.1 | ¿El repo va a GitHub? ¿Privado o público? | Privado; solo se sube `main` | <…> |
| 8.2 | ¿Quién revisa y aprueba cada apartado? | El dueño, un apartado a la vez | <…> |
| 8.3 | ¿Qué constructores se usan (Codex, Antigravity) y para qué capa? | Codex la API; Claude las pantallas | <…> |
| 8.4 | ¿Se autoriza un revisor adversario por módulo o solo en los de riesgo alto? | Solo en los de riesgo alto | <…> |
| 8.5 | ¿Se puede leer el repo del sistema viejo? ¿Y escribir en él? | Leer sí; escribir nunca | <…> |

## 9. Cierre

- [ ] Todas las respuestas pasadas a `docs/decisiones.md` con fecha.
- [ ] Lo no contestado, anotado en «Pendiente de respuesta» con su recomendación.
- [ ] Secciones 1 a 7 de `docs/contrato.md` escritas con estas respuestas.
- [ ] Lista de módulos y su orden en `docs/estado.md`.
- [ ] Nota `project_bingo-web.md` creada en la memoria.
