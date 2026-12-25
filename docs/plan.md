# Plan de orquestación

Plantilla del plan que el orquestador presenta **antes** de lanzar ningún constructor. Se copia por trabajo
(`docs/planes/<AAAA-MM-DD>-<tema>.md`) o se presenta en el chat. Sin aprobación del dueño no se construye nada.

---

## Plan — <tema> — <AAAA-MM-DD>

- **Objetivo:** <una o dos frases>
- **Rama:** `orq/<tema>`
- **Nivel del cambio:** N1 | N2 | N3 | N4 (`docs/qa.md`)
- **Módulo y contrato:** `docs/modulos/<modulo>.md` · `docs/contrato.md` sección <N>
- **Fuera de este plan:** <lo que no se toca>

### Tareas

```
T1 — <título>
Constructor: codex | agy:<modelo> | claude
Modelo y esfuerzo: <modelo> · <low | medium>   (motivo: qué tiene que resolver la tarea)
Archivos: <lista exacta que puede tocar>
Hacer: <qué, con criterio concreto>
NO tocar: <archivos o zonas prohibidas>
Aceptación: <comando de prueba o comprobación observable>
```

```
T2 — <título>
Constructor: …
Modelo y esfuerzo: …
Archivos: …
Hacer: …
NO tocar: …
Aceptación: …
```

### Orden y dependencias

| Tarea | Depende de | Puede ir en paralelo con |
|---|---|---|
| T1 | — | — |
| T2 | T1 | — |

Una tarea a la vez sobre el mismo árbol. En paralelo solo con worktrees separados y archivos que no se pisen.

### Qué conecta el orquestador

- <línea en la lista de módulos del backend>
- <entrada en la lista de módulos del front>
- <sección del contrato>

### QA previsto

- Pruebas del cambio: <comandos>
- Recorrido en navegador: <pantallas, anchos, rol>
- Revisión adversaria: sí | no (obligatoria en N3 y N4)

### Preguntas para el dueño

| N.º | Pregunta | Recomendación |
|---|---|---|
| 1 | <…> | <…> |

### Aprobación

- [ ] Plan aprobado por el dueño el <AAAA-MM-DD>.

---

## Cómo partir bien las tareas

- Cada tarea cabe en una vuelta del constructor. Si tiene varias piezas, se parte; no se sube de modelo.
- Orden habitual de un módulo: migración y modelo → validación pura → lectura → escritura → OpenAPI →
  tipos y datos del front → pantallas → pruebas del front.
- Lo compartido (lista de módulos, permisos, esquema de pruebas) lo conecta el orquestador, no una tarea.
- La aceptación es un comando o algo que se ve en pantalla, nunca «que funcione».
- Lo de una o dos líneas es tarea de Claude.

## Informe de cierre

| Tarea | Constructor | Modelo y esfuerzo | Rondas | Causa de las rondas | Commit |
|---|---|---|---|---|---|
| T1 | <…> | <…> | <…> | <…> | <…> |

- Suite completa: <comando y resultado>
- QA: <veredicto>
- Pendientes: <…>
- Propuesta: fundir `orq/<tema>` a `main` (espera aprobación).
