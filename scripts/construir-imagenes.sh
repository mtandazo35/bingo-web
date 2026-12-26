#!/usr/bin/env bash
# Construye las dos imágenes de una versión a partir de este código, con la marca del commit que comprueba el servidor.
#   bash scripts/construir-imagenes.sh <prefijo> <version> <commit> <fecha>
# Deja <prefijo>-api:<version> y <prefijo>-web:<version>. No las sube.
set -Eeuo pipefail
[[ $# -eq 4 ]] || { sed -n '2,4s/^# \{0,1\}//p' "$0" >&2; exit 2; }
cd "$(dirname "${BASH_SOURCE[0]}")/.."
for parte in api web; do
    datos=()
    [[ "$parte" == web ]] || datos=(--build-arg "VERSION=$2" --build-arg "COMMIT=$3" --build-arg "FECHA=$4")
    docker build -q --provenance=false "${datos[@]}" \
        --label "org.opencontainers.image.source=https://github.com/mtandazo35/bingo-web" \
        --label "org.opencontainers.image.version=$2" --label "org.opencontainers.image.revision=$3" \
        -t "$1-$parte:$2" "$parte"
done
