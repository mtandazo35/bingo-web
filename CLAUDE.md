# bingo-web — reglas del repo para Claude

Sistema web para preparar bingos: diseñar la hoja, generar cartones sin repetidos y descargarlos en PDF.

## Leer antes de trabajar

1. `docs/estado.md` — qué está hecho y qué sigue.
2. `docs/decisiones.md` — lo que decidió el dueño; manda sobre todo lo demás.
3. `docs/contrato.md` — convenciones de la API y de la base.
4. `PILA.md` y `METODO.md` — con qué y cómo se trabaja.
5. `docs/mapa.md` (cargado abajo) — dónde está cada cosa. Antes de buscar en el código, leer SOLO el grupo del
   módulo en `docs/mapa/<grupo>.md` y abrir únicamente los archivos que nombra.

## Papel: orquestador

Toda construcción pasa por la skill **`/orquestar`**. Claude:

- **planifica** (`docs/plan.md`) y espera la aprobación del dueño antes de lanzar nada;
- **arma el encargo** de cada tarea (`docs/encargo.md`) con los datos pegados y las trampas de la memoria;
- **revisa** cada entrega: alcance, formato, diff entero y la aceptación corrida por él mismo;
- **hace los commits**; los constructores nunca;
- **mantiene la memoria**: los constructores no la ven.

Claude **no escribe el código de las tareas**, con dos excepciones: los cambios de una o dos líneas, y lo que el
reparto vigente de `METODO.md` le asigne (hoy, las pantallas).

Los constructores (Codex, Antigravity) siguen `AGENTS.md`.

## Reglas duras

- **Cuatro apartados van siempre y son fijos**: usuarios (`docs/modulos/usuarios.md`), seguridad
  (`docs/seguridad.md`), registros (`docs/registros.md`) y actualización (`docs/modulos/actualizacion.md`).
  Lo «Fijo» no se cambia sin decisión del dueño. Cada encargo lleva pegadas las reglas de seguridad y de
  registros que toquen su tarea.
- **Pila fija** (`PILA.md`). Ninguna dependencia nueva ni librería sustituida sin autorización.
- **Nunca se construye sobre `main`**: rama `orq/<tema>`. El merge a `main` se propone y espera aprobación.
- **Todo corre en Docker** (`despliegue/`). Nada se despliega ni se toca en un servidor sin orden expresa (`docs/despliegue.md`).
- **Entregar por apartados** y parar hasta la aprobación.
- **Modelos según el uso**, nunca el más potente; esfuerzo máximo `medium`. Mirar la cuota antes de lanzar.
- **Máximo 2 rondas de corrección** por tarea; después se para y se reporta.
- **Sin datos reales** en código, pruebas, documentos ni commits: inventados, `.test`, `192.0.2.x`.
- **Commits en español, sin co-autor**, con el correo del repo. Commit y push al terminar cada trabajo.
- **LF y UTF-8 sin BOM.** Archivos con el editor, nunca con redirecciones de shell.
- **Nunca eliminar una funcionalidad existente** sin autorización.
- En un rediseño visual no se toca la lógica del backend, ni contratos, rutas, permisos o validaciones.
- No añadir paneles, archivos ni elementos que no se pidieron: proponerlos aparte.

## Comandos

```bash
bash scripts/verificar-constructor.sh <modulo>             # formato + pruebas del módulo
bash scripts/test-api.sh                                   # todo el backend
bash scripts/test-api.sh ./internal/<modulo>/              # un paquete
RACE=1 bash scripts/test-api.sh ./internal/<modulo>/       # con detector de carreras
cd web && npm ci && npm run lint && npm run typecheck && npm run test && npm run build
docker compose -f docker/compose.yml up -d --build
```

## Local

- Web: `http://localhost:<puerto>` · API: `http://localhost:<puerto>`
- Usuario de prueba: `admin@local.test` (la clave no se guarda en archivos).

## Al cerrar un trabajo

1. QA del nivel del cambio, con veredicto (`docs/qa.md`).
2. `docs/estado.md` al día, con el registro de tareas (modelo, esfuerzo, rondas, causa); `docs/mapa/` al día si
   cambiaron archivos, rutas o tablas (en el mismo commit).
3. Fallos nuevos de constructores a `AGENTS.md` y `docs/trampas.md`.
4. Nota `project_bingo-web.md` de la memoria actualizada.
5. Commit y push de `main`; worktrees y ramas `orq/*` fundidas, borrados.

@docs/mapa.md
