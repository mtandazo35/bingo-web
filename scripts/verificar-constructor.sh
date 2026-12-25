#!/usr/bin/env bash
# Comprobación que un constructor (Codex, Antigravity) corre ANTES de entregar, desde la raíz del worktree:
#
#   bash scripts/verificar-constructor.sh <modulo>        p. ej.  bash scripts/verificar-constructor.sh clientes
#
# Revisa SOLO lo que cambió en el árbol de trabajo (git ls-files -mo):
#   1. formato: BOM, cualquier CR (también finales mezclados, que `file` no detecta) y tildes perdidas («petici?n»);
#   2. web (si cambió algo en web/ y existe web/node_modules): typecheck, eslint y vitest del módulo;
#   3. Go (si cambió algo en api/): gofmt -l y las pruebas del paquete, SOLO si Docker responde (en el sandbox de los
#      constructores no hay Docker: lo dice y lo deja para el orquestador).
# Sale con código distinto de 0 si algo falla. No modifica ningún archivo.
set -uo pipefail

MODULO="${1:-}"
if [[ -z "$MODULO" || ! "$MODULO" =~ ^[a-z0-9_-]+$ ]]; then
    echo "uso: bash scripts/verificar-constructor.sh <modulo>   (p. ej. clientes)" >&2
    exit 2
fi
RAIZ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$RAIZ" || exit 2
export LC_ALL=en_US.UTF-8

FALLOS=0
fallo() { echo "FALLA  $*"; FALLOS=$((FALLOS + 1)); }
bien() { echo "OK     $*"; }

mapfile -t CAMBIADOS < <(git ls-files -mo --exclude-standard | grep -v '^web/node_modules/')
if [[ ${#CAMBIADOS[@]} -eq 0 ]]; then
    echo "No hay cambios en el árbol de trabajo."
    exit 0
fi
echo "Archivos cambiados (${#CAMBIADOS[@]}):"
printf '  %s\n' "${CAMBIADOS[@]}"

# 1. Formato
for f in "${CAMBIADOS[@]}"; do
    [[ -f "$f" ]] || continue
    if [[ "$(head -c3 "$f" | od -An -tx1 | tr -d ' \n')" == "efbbbf" ]]; then
        fallo "BOM al inicio: $f"
    fi
    if [[ "$(tr -cd '\r' < "$f" | wc -c)" -gt 0 ]]; then
        fallo "tiene CR (finales CRLF o mezclados): $f"
    fi
    # Tildes convertidas en '?': una '?' pegada a una letra minúscula, fuera de los usos de SQL y de URLs. Este mismo
    # script contiene el patrón, así que no se revisa a sí mismo.
    # `'?raw'` es la consulta de Vite para importar un archivo como texto (pruebas de seguridad), no una tilde.
    [[ "$f" == "scripts/verificar-constructor.sh" ]] && continue
    perdidas="$(grep -nP '\?[a-záéíóúñ]' "$f" | grep -vP '= \?|\?,|\(\?|\? |\?\)|\?[a-z_]+=|\?\$|\x27\?raw\x27' || true)"
    if [[ -n "$perdidas" ]]; then
        fallo "posibles tildes perdidas en $f:"
        echo "$perdidas" | head -5 | sed 's/^/         /'
    fi
done
[[ $FALLOS -eq 0 ]] && bien "formato: UTF-8 sin BOM, LF, sin tildes perdidas"

# 2. Web
if printf '%s\n' "${CAMBIADOS[@]}" | grep -q '^web/'; then
    if [[ -d web/node_modules ]]; then
        (cd web && npm run --silent typecheck) && bien "web: typecheck" || fallo "web: typecheck"
        (cd web && npx eslint "src/features/$MODULO") && bien "web: eslint src/features/$MODULO" || fallo "web: eslint"
        (cd web && npx vitest run "src/features/$MODULO" 2>&1 | tail -6) ; estado=${PIPESTATUS[0]}
        [[ $estado -eq 0 ]] && bien "web: vitest src/features/$MODULO" || fallo "web: vitest"
    else
        fallo "web: falta web/node_modules (pídeselo al orquestador; no ejecutes npm install)"
    fi
fi

# 3. Go
if printf '%s\n' "${CAMBIADOS[@]}" | grep -q '^api/'; then
    if [[ ! -f scripts/test-api.sh ]]; then
        echo "AVISO  go: falta scripts/test-api.sh (se crea con la fundación); gofmt y pruebas los corre el orquestador"
    elif docker info >/dev/null 2>&1; then
        export MSYS_NO_PATHCONV=1
        RAIZ_H="$RAIZ"; pwd -W >/dev/null 2>&1 && RAIZ_H="$(pwd -W)"
        sinformato="$(docker run --rm -v "$RAIZ_H/api:/src" -w /src golang:1.27-alpine gofmt -l "./internal/$MODULO/" 2>&1)"
        [[ -z "$sinformato" ]] && bien "go: gofmt" || fallo "go: gofmt sin aplicar en: $sinformato"
        bash scripts/test-api.sh "./internal/$MODULO/" 2>&1 | tail -15; estado=${PIPESTATUS[0]}
        [[ $estado -eq 0 ]] && bien "go: pruebas de ./internal/$MODULO/" || fallo "go: pruebas"
    else
        echo "AVISO  go: sin Docker en este entorno; gofmt y pruebas los corre el orquestador"
    fi
fi

echo
if [[ $FALLOS -eq 0 ]]; then
    echo "RESULTADO: todo correcto"
else
    echo "RESULTADO: $FALLOS fallo(s)"
    exit 1
fi
