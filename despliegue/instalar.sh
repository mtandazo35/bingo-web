#!/usr/bin/env bash
# Instala o vuelve a levantar Bingo web con Docker. Se puede repetir: no pisa .env ni los datos.
#
#   bash despliegue/instalar.sh                                  detrás de un proxy con HTTPS
#   WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash despliegue/instalar.sh   prueba por HTTP en red interna
#
# Variables (solo la primera vez, quedan en .env): WEB_BIND, WEB_PORT, COOKIE_SECURE, PUBLIC_URL, PROXY_CONFIABLE, ADMIN_CORREO.
# WEB_PORT, si no se dice, es 80; con WEB_BIND=127.0.0.1 (proxy en este servidor) es 8080.
# PUBLIC_URL es la dirección con la que entra la gente; la lleva el QR de las hojas: ponerla antes de imprimir.
# PROXY_CONFIABLE es la dirección del proxy con HTTPS si está en otra máquina; en este mismo servidor no hace falta.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=comun.sh
source ./comun.sh

docker compose version >/dev/null 2>&1 || { echo "Falta Docker con el complemento compose." >&2; exit 1; }

if [[ ! -f .env ]]; then
    escucha="${WEB_BIND:-127.0.0.1}"
    clave="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
    ( umask 077
      printf 'DB_CLAVE=%s\nWEB_BIND=%s\nWEB_PORT=%s\nCOOKIE_SECURE=%s\nPUBLIC_URL=%s\nPROXY_CONFIABLE=%s\n' \
          "$clave" "$escucha" "${WEB_PORT:-$(puerto_inicial "$escucha")}" "${COOKIE_SECURE:-true}" "${PUBLIC_URL:-}" "${PROXY_CONFIABLE:-}" > .env )
    echo "Creado despliegue/.env"
fi

version="$(version_del_codigo)"
fijar_version "$version"
# Antes de levantar: si las carpetas no existieran, Docker las crearía de root y la API no podría escribir.
bash instalar-actualizador.sh || echo "Aviso: el sistema funciona, pero no se podrá actualizar desde la pantalla." >&2
# Una versión publicada se descarga ya construida. Una copia de desarrollo, o cambiada a mano, se construye aquí.
if [[ "$version" != desarrollo ]] && git diff --quiet HEAD -- && traer_imagenes "$version" "$(git rev-parse HEAD)"; then
    docker compose up -d --no-build --wait
elif [[ -f ../api/Dockerfile && -f ../web/Dockerfile ]]; then
    echo "Construyendo las imágenes en este equipo: tarda unos minutos."
    docker compose up -d --build --wait
else
    echo "No se pudieron descargar las imágenes de la versión $version. Revisa la conexión y repite." >&2
    exit 1
fi

admins="$(docker compose exec -T db psql -U bingo -d bingo -tAc 'SELECT count(*) FROM usuarios')"
usuario=""; clave=""
if [[ "$admins" == "0" ]]; then
    creado="$(docker compose exec -T api api admin-inicial --correo "${ADMIN_CORREO:-admin@bingo.local}")"
    usuario="$(sed -n 's/^Administrador creado: //p' <<< "$creado")"
    clave="$(sed -n 's/^Clave .*: //p' <<< "$creado")"
    # La clave no se puede volver a pedir: si el texto cambiara, mejor feo que perdida.
    [[ -n "$usuario" && -n "$clave" ]] || echo "$creado"
    docker compose exec -T api api plantillas || echo "Aviso: no se pudieron cargar las plantillas de bingo." >&2
fi
mostrar_resumen "$usuario" "$clave"
