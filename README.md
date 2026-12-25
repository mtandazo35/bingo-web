# bingo-web

Sistema web para preparar bingos: se diseña la hoja, se generan los cartones sin repetidos y se descargan en PDF para
imprimir. Reemplaza a un programa de escritorio antiguo que dependía de Excel; está escrito desde cero.

## Instalar con Docker

```bash
bash despliegue/instalar.sh          # detrás de un proxy con HTTPS; escucha en 127.0.0.1:8080
```

Para probar por HTTP en una red interna: `WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash despliegue/instalar.sh`.

La primera vez crea `despliegue/.env` con una clave de base al azar y muestra **una sola vez** la clave del
administrador. La base empieza vacía. Repetir el comando reconstruye y levanta sin tocar los datos.

Actualizar: desde la pantalla «Actualización» o con `bash despliegue/actualizar.sh vX.Y.Z`. El servidor debe ser un clon de este
repositorio con acceso de lectura (`docs/modulos/actualizacion.md`).

Respaldo de la base: `bash despliegue/respaldar.sh [carpeta]` (por defecto `/root/backups`).

## Desarrollo

- API en Go sobre PostgreSQL (`api/`), interfaz en React (`web/`). Dónde está cada cosa: `docs/mapa.md`.
- Pruebas: `bash scripts/test-api.sh` y, en `web/`, `npm run typecheck && npm run lint && npm test && npm run build`.
- Qué está hecho y qué sigue: `docs/estado.md`. Decisiones: `docs/decisiones.md`.
