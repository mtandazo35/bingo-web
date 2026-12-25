#!/usr/bin/env bash
# Ejecuta las pruebas del backend en Docker: un PostgreSQL DESECHABLE y golang:1.27.
#
#   bash scripts/test-api.sh                         todo
#   bash scripts/test-api.sh ./internal/dbx/         un paquete
#   bash scripts/test-api.sh -run TestX ./internal/dbx/
#   RACE=1 bash scripts/test-api.sh ./internal/dbx/  con el detector de carreras
#
# RACE=1 ejecuta `go test -race`: el detector exige cgo, asi que usa CGO_ENABLED=1 e
# instala gcc y musl-dev en el contenedor (tarda mas; usalo en los paquetes con
# concurrencia, no en ./...). Sin RACE el comportamiento es el de siempre.
#
# No toca ningun entorno ni volumen tuyo: crea una red y un contenedor con nombre
# unico, sin publicar puertos, y los borra al terminar (incluso si se interrumpe).
# Es seguro ejecutarlo varias veces A LA VEZ (cada ejecucion usa los suyos).
#
# Las pruebas reciben TEST_DB_DSN apuntando a la base `postgres` del servidor desechable,
# con un usuario que puede crear y borrar bases (una por prueba).
set -Eeuo pipefail

RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# En Windows (Git Bash) docker necesita rutas con letra de unidad y no debe
# reescribir las rutas del contenedor.
export MSYS_NO_PATHCONV=1
if pwd -W >/dev/null 2>&1; then RAIZ_H="$(cd "$RAIZ" && pwd -W)"; else RAIZ_H="$RAIZ"; fi

IMAGEN_DB="postgres:18-alpine"
IMAGEN_GO="golang:1.27-alpine"

ID="$$-$RANDOM"
RED="prueba-red-$ID"
DB="prueba-db-$ID"

limpiar() {
    docker rm -f "$DB" >/dev/null 2>&1 || true
    docker network rm "$RED" >/dev/null 2>&1 || true
}
trap limpiar EXIT

docker network create "$RED" >/dev/null
# Base de pruebas EN MEMORIA y sin sincronizar a disco: las pruebas crean y borran una base
# por prueba y el disco seria el cuello de botella. Es desechable: perder datos al apagarse
# no importa. `SLOW_DB=1` vuelve al modo con disco y durabilidad normal.
if [[ "${SLOW_DB:-0}" == "1" ]]; then
    docker run -d --name "$DB" --network "$RED" -e POSTGRES_PASSWORD=test -e TZ=UTC \
        "$IMAGEN_DB" -c max_connections=500 >/dev/null
else
    docker run -d --name "$DB" --network "$RED" --tmpfs /var/lib/postgresql:rw,size=3g \
        -e POSTGRES_PASSWORD=test -e TZ=UTC "$IMAGEN_DB" \
        -c fsync=off -c synchronous_commit=off -c full_page_writes=off \
        -c max_connections=500 >/dev/null
fi

# Esperar a que acepte conexiones POR RED: durante la inicializacion el servidor temporal
# solo escucha por socket, asi que preguntar por 127.0.0.1 espera al definitivo.
listo=0
for _ in $(seq 1 90); do
    if docker exec "$DB" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then listo=1; break; fi
    sleep 1
done
if [[ "$listo" != "1" ]]; then
    echo "La base de pruebas no llego a aceptar conexiones." >&2
    docker logs "$DB" 2>&1 | tail -15 >&2
    exit 2
fi

# Cache de modulos compartida entre ejecuciones (y entre agentes): acelera mucho.
docker volume create sistema-gomod >/dev/null 2>&1 || true

ARGS=("$@")
[[ ${#ARGS[@]} -gt 0 ]] || ARGS=(./...)
# go vet no acepta las banderas de go test (-run, -v...): solo recibe los paquetes.
VET=()
for a in "${ARGS[@]}"; do
    if [[ "$a" == ./* ]]; then VET+=("$a"); fi
done
[[ ${#VET[@]} -gt 0 ]] || VET=(./...)

# RACE=1: detector de carreras (necesita cgo y un compilador de C).
if [[ "${RACE:-0}" == "1" ]]; then
    CGO=1
    ORDEN='apk add --no-cache gcc musl-dev >/dev/null && go vet $VET_PAQUETES && go test -race -count=1 "$@"'
else
    CGO=0
    ORDEN='go vet $VET_PAQUETES && go test -count=1 "$@"'
fi

docker run --rm --network "$RED" \
    -v "$RAIZ_H/api:/src" -v sistema-gomod:/go/pkg/mod -w /src \
    -e "CGO_ENABLED=$CGO" -e "VET_PAQUETES=${VET[*]}" \
    -e "TEST_DB_DSN=postgres://postgres:test@$DB:5432/postgres?sslmode=disable" \
    "$IMAGEN_GO" sh -c "$ORDEN" sh "${ARGS[@]}"
