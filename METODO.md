# Método de trabajo de bingo-web

Cómo se arma el sistema desde cero y cómo se trabaja cada día. Manda sobre las costumbres de cualquier agente.

**Todo trabajo de construcción pasa por el orquestador** (skill `/orquestar`): Claude planifica, reparte, revisa,
prueba y hace los commits; los constructores escriben. La skill es la fuente de verdad del flujo y de los
modelos; este documento dice cómo se aplica en este repo.

## 1. Principios

1. **Análisis primero.** Se audita y se propone; los cambios se anuncian y esperan aprobación.
2. **El contrato va antes que el código.** `docs/contrato.md` es la fuente de verdad.
3. **Módulo a módulo.** Un apartado terminado, visible y revisado antes de empezar el siguiente.
4. **Todo se construye y se prueba en local.** Nada va a un servidor sin una orden expresa de despliegue.
5. **El servidor decide.** La interfaz solo ofrece lo que el rol puede hacer; el permiso se comprueba en la ruta y en el servicio.
6. **Comprobar que funciona, no que está.** Una prueba que pasa igual con el código roto no prueba nada.
7. **Sin datos reales en el código.** Nombres inventados, dominios `.test`, IPs `192.0.2.x`.
8. **Todo en español**: interfaz, errores, comentarios, commits y nombres de código.

## 1 bis. Lo que todo sistema lleva siempre

No se negocia por proyecto ni se deja para después. Cada uno tiene su especificación fija:

| Apartado | Especificación | Cuándo se construye |
|---|---|---|
| Usuarios (login, sesión, perfil, roles) | `docs/modulos/usuarios.md` | Fase 3, es el módulo de referencia |
| Seguridad | `docs/seguridad.md` | Desde la fundación; se comprueba en cada módulo |
| Registros (auditoría, accesos, técnico) | `docs/registros.md` | Desde la fundación; cada módulo audita lo suyo |
| Actualización del sistema | `docs/modulos/actualizacion.md` | Antes del primer servidor |

Un plan que omita alguno de los cuatro no está completo, y un módulo que no cumpla seguridad y registros no se aprueba.

## 2. Fases para arrancar desde cero

| Fase | Qué se hace | Quién | Sale de aquí |
|---|---|---|---|
| 0. Alcance | `docs/cuestionario.md` contestado por el dueño | Orquestador + dueño | `docs/decisiones.md` |
| 1. Contrato | Convenciones de API, error único, paginación, sesión, permisos, base | Orquestador | `docs/contrato.md` |
| 2. Fundación | Paquetes compartidos, migraciones, scripts de prueba, esqueleto web, Compose. Una tarea a la vez sobre lo compartido | `/orquestar` | Suite en verde |
| 3. Módulo de referencia | Login y Usuarios con roles, con el QA completo | `/orquestar` + revisor | `docs/guia-modulo.md` con nombres reales |
| 4. Módulos | Uno a la vez, de menor a mayor riesgo; dinero y facturación al final | `/orquestar` | Un módulo aprobado por vuelta |
| 5. Servidor de pruebas | `docs/despliegue.md`: Compose de servidor + instalador en `/root`, VPS Debian. Módulo de actualización construido y probado ahí | Orquestador | Sistema probado donde va a correr |
| 6. Producción | Solo con orden expresa, respaldo verificado y vuelta atrás escrita | Dueño autoriza | — |

## 3. Reparto de trabajo

| Papel | Quién | Qué hace | Qué no hace |
|---|---|---|---|
| Orquestador | Claude | Plan, contrato, encargos, revisión del diff, pruebas, commits, memoria | Escribir el código de las tareas; fiarse de un informe |
| Constructor de API | Codex | Lógica, rutas, pruebas, OpenAPI | Commits, tocar lo congelado, instalar dependencias |
| Diseño UX/UI | Antigravity (Flash) | Especificación corta de pantallas: estructura, estados, accesibilidad, móvil | Código de producción; modelo Pro sin permiso |
| Pantallas | Claude, mientras no haya Flash disponible | Frontend del módulo | — |
| Revisor adversario | Otro agente | Ejecuta, ataca, hace mutaciones, da veredicto (`docs/qa.md`) | Escribir código de producto |
| Dueño | Persona | Decide alcance, aprueba el plan y cada apartado | — |

Excepción del orquestador: un cambio de una o dos líneas o un renombre lo hace Claude, porque delegar cuesta más.

El constructor no ve la memoria ni el historial: **lo que no va en el encargo, no existe para él.**

## 4. Flujo con `/orquestar`

### 4.1 Antes de lanzar nada

- [ ] El cwd es este repo (nunca `informacion` ni otro repo: los worktrees se crearían allí).
- [ ] `git status --porcelain` vacío.
- [ ] Rama de trabajo `orq/<tema>` creada. Nunca se construye sobre `main`.
- [ ] `AGENTS.md` existe y está al día.
- [ ] Constructor con sesión: `codex login status` · `agy models`.
- [ ] Cuota revisada (AI Control Center; en `agy`, buscar `RESOURCE_EXHAUSTED` en su último log).
- [ ] `npm ci` hecho en el árbol donde va a trabajar el constructor (su sandbox no tiene red).

### 4.2 Plan y aprobación

El orquestador lee el código necesario, parte el trabajo en tareas pequeñas y verificables con el formato de
`docs/plan.md`, presenta el plan completo y **espera la aprobación del dueño**. Ningún constructor se lanza antes.

### 4.3 Construir, una tarea a la vez

1. Encargo según `docs/encargo.md`, escrito en el scratchpad (no en el repo), con los datos **pegados**.
2. Un constructor por vez sobre el mismo árbol. Dos a la vez solo en worktrees separados y con archivos que no se pisen.
3. Bloque chico por vuelta: validación pura → escritura con base → pantalla → correcciones.

### 4.4 Revisión de cada entrega (obligatoria)

1. `git status` y `git diff`: ¿tocó solo los archivos permitidos? Lo demás se revierte.
2. `bash scripts/verificar-constructor.sh <modulo>`: formato y pruebas del módulo.
3. Leer el diff entero: que cumpla lo pedido, sin datos reales ni secretos.
4. Correr la prueba de aceptación de **esa** tarea.
5. Resultado:
   - **Pasa** → commit con la identidad del repo, sin co-autor → push de la rama si aplica.
   - **Falla** → corrección concreta al mismo constructor. **Máximo 2 rondas.** Si sigue fallando: parar,
     `git restore` de la tarea y reportar al dueño.

Bucle de errores: primer fallo, leer el error; segundo fallo equivalente, cambiar de estrategia (encargo o bloque
más chico); tercero, parar y diagnosticar. Nunca se reintenta lo mismo ni se sube de modelo sin conocer la causa.

### 4.5 Entrega del apartado

Se carga en local, resumen corto de qué mirar, y **se para** hasta la aprobación del dueño.

### 4.6 Cierre

1. Suite completa una vez.
2. QA según el nivel del cambio (`docs/qa.md`).
3. Informe: tareas, constructor y modelo de cada una, rondas, commits, pruebas y pendientes.
4. Proponer el merge a `main`; no se hace sin aprobación.
5. `docs/estado.md`, `docs/trampas.md` y la nota de memoria actualizados; push de `main`.
6. Borrar los worktrees y las ramas `orq/*` ya fundidas.

## 5. Modelos y cuota

La calidad no se compra con modelo: sale de encargos cerrados, bloques chicos y revisión con evidencia.
**Se mide la tarea, no el riesgo del negocio**: el riesgo lo cubren el encargo, la revisión y las pruebas.

| Tarea | Constructor | Nivel |
|---|---|---|
| Una o dos líneas, renombre, formato | Claude | — |
| Edición sencilla o corrección ya diagnosticada | Codex | Modelo bajo, esfuerzo `low` |
| Implementación normal con patrón y datos pegados | Codex | Modelo bajo, esfuerzo `medium` |
| Problema complejo y delimitado, o lo que el modelo bajo no resolvió con buen encargo | Codex | Modelo intermedio, `medium` |
| Lo que el intermedio no resuelve | Partir en bloques o subtarea de Claude | — |
| Especificación UX/UI | Antigravity | Flash `medium` |
| Revisión, búsqueda y respaldo | Subagentes de Claude | sonnet; haiku para lo mecánico |

- Los nombres exactos de los modelos están en la skill `/orquestar`; los de `agy` se leen de `agy models` en cada sesión.
- Prohibido sin autorización expresa del dueño: los modelos más potentes de cada constructor y cualquier esfuerzo
  sobre `medium`. El hook `guardia_modelos.py` lo bloquea antes de ejecutar.
- Con la ventana de cuota por encima del 70 %: bajar un escalón o esperar, y avisar.
- Se anota por tarea modelo, esfuerzo, vueltas y causa en `docs/estado.md`, para calibrar las siguientes.

## 6. Nivel del cambio y rigor

| Nivel | Qué es | Proceso |
|---|---|---|
| N1 cosmético | Textos, estilos, orden | Validación automática + revisión del autor |
| N2 funcional | Lógica, informes, filtros, API | + prueba que falla antes del arreglo + una revisión cruzada + vuelta atrás |
| N3 sensible | Autenticación, permisos, datos, migraciones, dinero | + revisión adversaria, pruebas negativas, respaldo verificado antes, autorización humana |
| N4 compartido | Equipos o sistemas de terceros | + respaldo del sistema ajeno, autorización de su dueño, vuelta atrás probada |

Ante la duda, se sube de nivel. Aplicar N3 a un cambio de texto no da calidad: da que se deje de usar el proceso.
El detalle de qué se comprueba en cada nivel está en `docs/qa.md`.

## 7. Pruebas

- **Backend**: integración sobre una base real y desechable por prueba.
- **Frontend**: Vitest + Testing Library + MSW. Una petición sin manejador falla la prueba.
- **Mutaciones manuales**: romper el código a propósito y comprobar que una prueba falla.
- **Sin esperas por tiempo real**: promesas diferidas, barreras y reloj inyectado.
- **Contra datos reales** cuando existan: el oráculo sintético no encuentra lo que encuentran los datos de verdad.
- Primero las pruebas del cambio; la suite completa una vez, en la revisión final.
- Las pruebas viven en el repo, nunca en un temporal.

## 8. Git

- Carpeta hermana propia bajo `GitHub\`, repo independiente, remoto privado.
- Commits en español, con el correo configurado en el repo, **sin co-autor** ni «Generated with». Los hace el orquestador.
- Tras cada trabajo: commit y push. Solo se sube `main`; las ramas `orq/*` quedan locales.
- Antes del primer push: sin `.env`, volcados, respaldos, correos ni IPs reales, tampoco en el historial.
- `git stash` no se usa (es compartido entre worktrees): `git restore -- <archivo>`.

## 9. Interfaz

Las reglas y la base visual están en `docs/interfaz.md`. Lo que no cambia:

- No se añade un panel ni un elemento que no se pidió: se propone aparte.
- Al tocar una función se actualiza el apartado de documentación de la misma aplicación.
- Nunca se elimina una funcionalidad existente sin autorización.

## 10. Servidores

El procedimiento completo está en `docs/despliegue.md`. Lo que no cambia:

- Respaldo antes de tocar nada; instaladores en `/root`; SSH solo con clave pública.
- Todo despliegue necesita orden expresa del dueño.

## 11. Memoria y documentación

| Dónde | Qué va |
|---|---|
| `docs/estado.md` del repo | Diario: hecho, pendiente, cómo reanudar, registro de tareas |
| `docs/trampas.md` y `AGENTS.md` | Cada fallo nuevo de un constructor |
| Nota `project_bingo-web.md` | Estado real: desplegado o no, dónde corre, pendientes |
| Nota `project_<servicio>_<ip>.md` | Todo lo que tocó un servidor |
| Vault MAAT | RAW captura, WIKI conocimiento, OUTPUT entregables |

## 12. Lista para dar un módulo por hecho

- [ ] Pruebas del backend en verde, con `go vet`, `archtest` y `gofmt` limpio.
- [ ] Lint, tipos, pruebas y compilación del front en verde.
- [ ] Lista de QA del módulo completa y veredicto anotado (`docs/qa.md`).
- [ ] Solo archivos del módulo en el diff; LF; sin `.env` ni datos reales.
- [ ] Recorrido en navegador a 390 px y escritorio.
- [ ] Aprobado por el dueño; fundido a `main`.
- [ ] `docs/estado.md` y la nota de memoria actualizados; commit y push.
