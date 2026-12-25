#!/usr/bin/env bash
# Instala o vuelve a levantar Bingo web con Docker. Se puede repetir: no pisa .env ni los datos.
#
#   bash despliegue/instalar.sh                                  detrás de un proxy con HTTPS
#   WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash despliegue/instalar.sh   prueba por HTTP en red interna
#
# Variables (solo la primera vez, quedan en .env): WEB_BIND, WEB_PORT, COOKIE_SECURE, PUBLIC_URL, ADMIN_CORREO.
# PUBLIC_URL es la dirección con la que entra la gente; la lleva el QR de las hojas: ponerla antes de imprimir.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=comun.sh
source ./comun.sh

docker compose version >/dev/null 2>&1 || { echo "Falta Docker con el complemento compose." >&2; exit 1; }

if [[ ! -f .env ]]; then
    clave="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
    ( umask 077
      printf 'DB_CLAVE=%s\nWEB_BIND=%s\nWEB_PORT=%s\nCOOKIE_SECURE=%s\nPUBLIC_URL=%s\n' \
          "$clave" "${WEB_BIND:-127.0.0.1}" "${WEB_PORT:-8080}" "${COOKIE_SECURE:-true}" "${PUBLIC_URL:-}" > .env )
    echo "Creado despliegue/.env"
fi

fijar_version "$(version_del_codigo)"
# Antes de levantar: si las carpetas no existieran, Docker las crearía de root y la API no podría escribir.
bash instalar-actualizador.sh || echo "Aviso: el sistema funciona, pero no se podrá actualizar desde la pantalla." >&2
docker compose up -d --build --wait

admins="$(docker compose exec -T db psql -U bingo -d bingo -tAc 'SELECT count(*) FROM usuarios')"
if [[ "$admins" == "0" ]]; then
    docker compose exec -T api api admin-inicial --correo "${ADMIN_CORREO:-admin@bingo.local}"
fi
echo "Listo: http://$(docker compose port web 80)"
