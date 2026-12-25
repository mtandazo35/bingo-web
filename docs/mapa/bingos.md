# Mapa — bingos

### eventos (en pantalla, «Bingos»)
- Qué: diseño de la hoja, generación de cartones, PDF y consulta de una hoja.
- API: `api/internal/eventos/` — `/api/eventos`. Extra: `cartones.go` (azar, figuras, huella de unicidad, códigos).
- PDF: `api/internal/hojapdf/hojapdf.go` — dibuja la hoja A4 sin librerías; no conoce la base.
- Para cambiar… el aspecto impreso → `hojapdf.go` **y** `VistaHoja.tsx` (la vista previa lo imita); las figuras de la
  lista → `figuras.ts`; los límites → `validacion.go`.
- Web: `web/src/features/eventos/` — `EventosPage` (lista), `EventoPage` (ficha), `EventoFormPage` (alta y edición),
  `EditorFiguras`, `VistaHoja`, `papel.ts`, `imagen.ts` (reduce el logo).
- Tablas: `eventos`, `hojas`, `cartones` (migración `0300`).
- Trampas: la huella ordena los números por columna, así que el índice único también rechaza el mismo cartón en otro
  orden; generar bloquea la fila del evento, por eso la numeración no se cruza.
- El texto del centro se ajusta al tamaño de la casilla en tres sitios: `encajarCentro` (PDF) y `tamanoDelCentro` (vista previa y editor).
- Hecho: módulo completo → `api/internal/eventos`, `api/internal/hojapdf`, `web/src/features/eventos` · 2026-12-24
- Hecho: texto del centro visible en el editor y ajustado a la casilla → `hojapdf.go`, `papel.ts`, `EditorFiguras.tsx`, `VistaHoja.tsx` · 2026-12-24
