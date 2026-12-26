# Mapa — bingos

### eventos (en pantalla, «Bingos»)
- Qué: diseño de la hoja, generación de cartones, PDF y consulta de una hoja.
- API: `api/internal/eventos/` — `/api/eventos`. Extra: `cartones.go` (azar, figuras, huella de unicidad, códigos),
  `imagenes.go`, `encabezado.go`, `revision.go` (comprobador de repetidas).
- PDF: `api/internal/hojapdf/` (`hojapdf.go`, `cabecera.go`, `imagenes.go`) — dibuja la hoja A4 sin librerías; no conoce la base.
- Para cambiar… el aspecto impreso → `hojapdf.go` **y** `VistaHoja.tsx` (la vista previa lo imita); las figuras de la
  lista → `figuras.ts`; los límites → `validacion.go`.
- Web: `web/src/features/eventos/` — `EventosPage` (lista), `EventoPage` (ficha), `EventoFormPage` (alta y edición),
  `EditorFiguras`, `VistaHoja`, `papel.ts`, `imagen.ts` (reduce cada imagen), `EditorEncabezado`,
  `EditorImagenes`, `EliminarBingoDialog`.
- Tablas: `eventos`, `hojas`, `cartones` y `evento_imagenes` (migraciones `0300` y `0303`).
- Trampas: las medidas del encabezado están en `cabecera.go` y en `papel.ts`: se cambian a la vez; la huella ordena los números por columna, así que el índice único también rechaza el mismo cartón en otro
  orden; generar bloquea la fila del evento, por eso la numeración no se cruza.
- El texto del centro se ajusta al tamaño de la casilla en tres sitios: `encajarCentro` (PDF) y `tamanoDelCentro` (vista previa y editor).
- Hecho: módulo completo → `api/internal/eventos`, `api/internal/hojapdf`, `web/src/features/eventos` · 2026-12-24
- Hecho: encabezado e imágenes a medida, números iguales, centro con número y comprobador de repetidas · 2026-12-25
- Hecho: bingo loco = los 5 primeros números; si nadie, sigue con quina o llena (`partidas.sigue`) → `revisarLoco` en `juego/modalidad.go`, `enCurso` y `leSirve` en `modalidades.ts` · 2026-12-26
- Hecho: formas de ganar → `juego/modalidad.go`, `modalidades.ts`; terminar el bingo → `Terminar` en `juego/service.go`, `NuevaPartida.tsx` · 2026-12-26
- Hecho: «Faltan N números para tener un ganador» para quien dirige → `Completos` en `juego/service.go`, `JuegoPage.tsx` · 2026-12-26
- Hecho: cada tabla impresa lleva «Tabla 2» y su número «00012-2», que lee el comprobador → `hojapdf.go`, `VistaHoja.tsx`, `bolas.ts` · 2026-12-26
- Hecho: rótulo de cada tabla opcional (`encabezado.sin_rotulo`) → `encabezado.go`, `hojapdf.go`, `EditorEncabezado.tsx`, `VistaHoja.tsx`; nombres en el juego → `bolas.ts` · 2026-12-26
- Hecho: QR opcional por bingo (`encabezado.sin_qr`) → `encabezado.go`, `handler.go`, `EditorEncabezado.tsx`, `VistaHoja.tsx` · 2026-12-26
- Hecho: bingos de plantilla en una instalación nueva → `plantillas.go`, `api/cmd/api/admin.go`, `despliegue/instalar.sh` · 2026-12-26
- Hecho: «Casilla del centro» (texto o número) con cualquier figura → `figuras.ts`, `EventoFormPage.tsx`, `EditorFiguras.tsx` · 2026-12-25
- Hecho: texto del centro visible en el editor y ajustado a la casilla → `hojapdf.go`, `papel.ts`, `EditorFiguras.tsx`, `VistaHoja.tsx` · 2026-12-24

### juego (día del bingo)
- Qué: partidas, números cantados, comprobación por número de hoja o QR, ganadores y pantalla del público.
- API: `api/internal/juego/` — `/api/eventos/{id}/juego`. QR: `api/internal/qr/` (codificador propio, sin librerías).
- Web: `web/src/features/juego/` — `JugarPage` (`/jugar`, «Iniciar jugada»), `NuevaPartida` (tablas y hojas), `JuegoPage` (`/eventos/:id/juego`), `PantallaPage` (`/pantalla/:id`, fuera del menú),
  `ComprobarHoja`, `TableroDeNumeros`, `bolas.ts` (letras y lectura del número o del QR).
- Tablas: `partidas`, `ganadores` (migraciones `0301` y `0302`). En pantalla una partida se llama «jugada».
- Trampas: toda escritura bloquea la fila del evento, igual que generar; las pantallas se refrescan por consulta cada 1-2 s;
  una bola suelta no va a la auditoría, la serie completa va al cerrar la partida.
- Hecho: módulo completo · 2026-12-25
