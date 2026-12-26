# bingo-web

Sistema web para preparar bingos: se diseña la hoja, se generan los cartones sin repetidos y se descargan en PDF para
imprimir. Reemplaza a un programa de escritorio antiguo que dependía de Excel; está escrito desde cero.

## ⚡ Quick install (one-liner)

En un servidor Debian 12/13 o Ubuntu 22.04/24.04, con la dirección por la que entrará la gente (la lleva el QR de las hojas):

```bash
curl -fsSL https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo env PUBLIC_URL=https://bingo.ejemplo.com bash
```

Queda en `127.0.0.1:8080`, para ponerle delante un proxy con HTTPS. El proxy debe mandar la dirección del visitante en
`X-Real-IP`. Si está en otra máquina, añade `WEB_BIND=0.0.0.0 PROXY_CONFIABLE=<IP_DEL_PROXY>` y queda en el puerto 80; en una instalación ya hecha,
se pone en `despliegue/.env` y se repite `bash despliegue/instalar.sh`.

**Para probar en una red interna**, sin proxy ni HTTPS (se entra por `http://<IP_DEL_SERVIDOR>`, puerto 80; otro con `WEB_PORT=8080`):

```bash
curl -fsSL https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo env WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash
```

Al terminar muestra la dirección para entrar, el usuario y la clave (una sola vez). Instala Docker si falta, descarga la última versión ya construida y levanta el sistema. De las carpetas del código solo queda `despliegue`,
con la configuración. Hace falta un servidor x86_64 (amd64). Repetirlo no cambia de versión ni
toca los datos.

## Instalar desde una copia del código

Con Docker ya instalado: `bash despliegue/instalar.sh`, con las mismas variables. Una versión publicada se descarga ya construida;
cualquier otra copia se construye en el equipo.

La primera vez crea `despliegue/.env` con una clave de base al azar y muestra **una sola vez** la clave del
administrador. Una instalación nueva trae seis bingos de plantilla, para editar o duplicar; en una que ya estaba
en marcha se cargan con `docker compose exec api api plantillas` (desde `despliegue/`). Repetir el comando vuelve a levantar sin tocar los datos.

Actualizar: desde la pantalla «Actualización» o con `bash despliegue/actualizar.sh vX.Y.Z`. El servidor debe ser un clon de este
repositorio con acceso de lectura (`docs/modulos/actualizacion.md`).

Respaldo de la base: `bash despliegue/respaldar.sh [carpeta]` (por defecto `/root/backups`).

## Desarrollo

- API en Go sobre PostgreSQL (`api/`), interfaz en React (`web/`). Dónde está cada cosa: `docs/mapa.md`.
- Pruebas: `bash scripts/test-api.sh` y, en `web/`, `npm run typecheck && npm run lint && npm test && npm run build`.
- Qué está hecho y qué sigue: `docs/estado.md`. Decisiones: `docs/decisiones.md`.
