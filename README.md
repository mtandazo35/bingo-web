# bingo-web

Sistema web para preparar bingos: se diseña la hoja, se generan los cartones sin repetidos y se descargan en PDF para
imprimir. Reemplaza a un programa de escritorio antiguo que dependía de Excel; está escrito desde cero.

## ⚡ Quick install (one-liner)

En un servidor Debian 12/13 o Ubuntu 22.04/24.04, con la dirección por la que entrará la gente (la lleva el QR de las hojas):

```bash
curl -fsSL https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo env PUBLIC_URL=https://bingo.ejemplo.com bash
```

Queda en `127.0.0.1:8080`, para ponerle delante un proxy con HTTPS.

**Para probar en una red interna**, sin proxy ni HTTPS (se entra por `http://<IP_DEL_SERVIDOR>:8080`):

```bash
curl -fsSL https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo env WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash
```

Instala Docker si falta, descarga la última versión en `/root/bingo-web` y levanta el sistema. Repetirlo no cambia de versión ni
toca los datos.

**Mientras el repositorio sea privado**, GitHub pide un token para descargar el instalador (de acceso detallado, solo para este
repositorio, con `Contents: Read-only`):

```bash
read -rsp 'Token: ' T; curl -fsSL -H "Authorization: Bearer $T" https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo env PUBLIC_URL=https://bingo.ejemplo.com bash; unset T
```

El token no se guarda. El instalador crea una llave de solo lectura para el servidor, enseña dónde pegarla en GitHub y espera.

## Instalar desde una copia del código

Con Docker ya instalado: `bash despliegue/instalar.sh`, con las mismas variables.

La primera vez crea `despliegue/.env` con una clave de base al azar y muestra **una sola vez** la clave del
administrador. La base empieza vacía. Repetir el comando reconstruye y levanta sin tocar los datos.

Actualizar: desde la pantalla «Actualización» o con `bash despliegue/actualizar.sh vX.Y.Z`. El servidor debe ser un clon de este
repositorio con acceso de lectura (`docs/modulos/actualizacion.md`).

Respaldo de la base: `bash despliegue/respaldar.sh [carpeta]` (por defecto `/root/backups`).

## Desarrollo

- API en Go sobre PostgreSQL (`api/`), interfaz en React (`web/`). Dónde está cada cosa: `docs/mapa.md`.
- Pruebas: `bash scripts/test-api.sh` y, en `web/`, `npm run typecheck && npm run lint && npm test && npm run build`.
- Qué está hecho y qué sigue: `docs/estado.md`. Decisiones: `docs/decisiones.md`.
