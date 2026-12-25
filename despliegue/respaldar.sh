#!/usr/bin/env bash
# Respalda la base de Bingo web y comprueba que el archivo se pueda leer.
#   bash despliegue/respaldar.sh [carpeta]      (por defecto /root/backups)
set -Eeuo pipefail
carpeta="${1:-/root/backups}"
cd "$(dirname "${BASH_SOURCE[0]}")"
umask 077
mkdir -p "$carpeta"
archivo="$(cd "$carpeta" && pwd)/bingo-web-$(date +%Y%m%d-%H%M%S).dump"
trap 'rm -f "$archivo"; echo "El respaldo falló." >&2' ERR
docker compose exec -T db pg_dump -U bingo -d bingo -Fc > "$archivo"
docker compose exec -T db pg_restore --list < "$archivo" | grep 'TABLE DATA public cartones' >/dev/null
echo "Respaldo: $archivo ($(du -h "$archivo" | cut -f1))"
