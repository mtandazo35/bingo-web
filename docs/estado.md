# Estado de bingo-web

Diario del repo. Lo más reciente arriba. Se actualiza al terminar cada bloque, antes del commit.

## Estado actual (leer esto primero)

- **Última actualización:** <AAAA-MM-DD HH:MM, hora de Ecuador>
- **Rama y commit:** `main` en `<hash>`
- **Corriendo en:** <local, puertos> · <servidor de pruebas, si existe>
- **Hecho:** <módulos terminados y aprobados>
- **En curso:** <bloque y en qué punto está>
- **Siguiente:** <próximo bloque>
- **Pendiente del dueño:** <preguntas o autorizaciones>

## Cómo reanudar si se pierde el contexto

1. Leer este archivo, `docs/decisiones.md` y la nota `project_bingo-web.md` de la memoria.
2. `git worktree list` y, por cada rama de trabajo: `git log --oneline HEAD..<rama>` y `git status --short`.
3. Para fundir una rama entregada: `git merge --no-ff <rama>`, `bash scripts/test-api.sh`, y en `web/`
   `npm ci && npm run lint && npm run typecheck && npm run test && npm run build`.
4. Si toca lo visible: reconstruir contenedores y recorrido en navegador.

## Módulos

| Módulo | Estado | Commit | Fecha | Notas |
|---|---|---|---|---|
| Fundación | <pendiente · en curso · hecho> | <…> | <…> | <…> |
| Login | <…> | <…> | <…> | <…> |
| Usuarios | <…> | <…> | <…> | <…> |

## Registro de tareas de constructores

Sirve para calibrar modelo y esfuerzo de las siguientes.

| Fecha | Plan y tarea | Constructor | Modelo y esfuerzo | Rondas | Causa de las rondas | Commit |
|---|---|---|---|---|---|---|
| <…> | <tema> T<n> | <…> | <…> | <…> | <…> | <…> |

## Diario

### <AAAA-MM-DD> — <título del bloque>

- Hecho: <…>
- Verificado con: <comandos y resultado>
- Trampas nuevas: <…>
- Pendiente: <…>
