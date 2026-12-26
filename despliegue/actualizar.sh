#!/usr/bin/env bash
# Actualiza Bingo web a una versión publicada (etiqueta vX.Y.Z de main). Lo usan igual la pantalla y la consola.
#
#   bash despliegue/actualizar.sh v1.2.0        actualiza a esa versión
#   bash despliegue/actualizar.sh --comprobar   mira qué versión hay publicada
#   bash despliegue/actualizar.sh --pedidos     atiende lo que pidió la pantalla (lo llama systemd)
#
# Respalda antes de tocar nada; si la versión nueva no arranca sana, vuelve sola a la anterior.
# Especificación: docs/modulos/actualizacion.md.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
# shellcheck source=comun.sh
source ./comun.sh

DIR_BUZON="${BINGO_ACTUALIZACION:-/var/lib/bingo-web/actualizacion}"
DIR_REGISTROS="${BINGO_REGISTROS:-/var/log/bingo-web}"
DIR_RESPALDOS="${BINGO_RESPALDOS:-/root/backups}"
MINIMO_MB="${BINGO_MINIMO_MB:-3000}"
SE_CONSERVAN=5
# Fuera de pedido/: aquí solo escribe root.
PUNTO="$DIR_BUZON/punto"
PASOS=(comprobar espacio respaldo traer construir recrear salud limpiar)

declare -A ESTADO_DE_PASO=()
PASO=""
# Hasta dónde se llegó, que decide qué hay que deshacer: nada | codigo (código cambiado) | parada (sistema detenido) |
# corte (base volcada con todo detenido; desde aquí la versión nueva puede haberla cambiado).
FASE=nada
EN_MARCHA=0
CODIGO="" ORIGEN="" DESDE="" HASTA="" INICIO="" RESPALDO="" REGISTRO=/dev/null
COMMIT_DESDE="" MIGRACIONES="" VOLCADO="" VOLCADO_CORTE=""

ahora() { date -u +%Y-%m-%dT%H:%M:%SZ; }
anotar() { printf '%s %s\n' "$(date '+%F %T')" "$*" | tee -a "$REGISTRO"; }

# ── JSON ────────────────────────────────────────────────────────────────────
json_texto() {
    local s
    s="$(printf '%s' "$1" | tr -d '\000-\010\013-\037\177')"
    s="${s//\\/\\\\}"; s="${s//\"/\\\"}"; s="${s//$'\t'/ }"; s="${s//$'\n'/\\n}"
    printf '"%s"' "$s"
}
json_campo() { local forma="\"$2\":\"([^\"]*)\""; [[ "$1" =~ $forma ]] && printf '%s' "${BASH_REMATCH[1]}"; return 0; }
guardar_json() { printf '%s\n' "$2" > "$DIR_BUZON/estado/.$1.nuevo"; chmod 644 "$DIR_BUZON/estado/.$1.nuevo"; mv -f "$DIR_BUZON/estado/.$1.nuevo" "$DIR_BUZON/estado/$1"; }

guardar_estado() { # en_curso resultado paso_fallido mensaje
    local p pasos="" fin=null
    [[ "$1" == true ]] || fin="\"$(ahora)\""
    for p in "${PASOS[@]}"; do pasos+="${pasos:+,}{\"nombre\":\"$p\",\"estado\":\"${ESTADO_DE_PASO[$p]:-pendiente}\"}"; done
    guardar_json estado.json "{\"codigo\":\"$CODIGO\",\"origen\":\"$ORIGEN\",\"desde\":\"$DESDE\",\"hasta\":\"$HASTA\",\"inicio\":\"$INICIO\",\"fin\":$fin,\"en_curso\":$1,\"resultado\":\"$2\",\"paso_fallido\":\"$3\",\"mensaje\":$(json_texto "$4"),\"respaldo\":\"$RESPALDO\",\"pasos\":[$pasos]}"
}

paso() {
    [[ -z "$PASO" ]] || ESTADO_DE_PASO[$PASO]=hecho
    PASO="$1"; ESTADO_DE_PASO[$PASO]=en_curso
    anotar "== $PASO"
    guardar_estado true "" "" ""
}

terminar() { # resultado mensaje
    EN_MARCHA=0
    anotar "Resultado: $1. $2"
    [[ "$1" == fallida ]] || fase nada
    if [[ "$1" == correcta ]]; then ESTADO_DE_PASO[$PASO]=hecho; guardar_estado false correcta "" "$2"
    else ESTADO_DE_PASO[$PASO]=fallido; guardar_estado false "$1" "$PASO" "$2"; fi
}

# Para todo fallo: deshace según hasta dónde se llegó, lo deja escrito y sale.
fallar() {
    EN_MARCHA=0
    anotar "FALLO en $PASO: $1"
    case "$FASE" in
        nada) terminar abortada "$1 No se cambió nada." ;;
        codigo)
            if git checkout -q --detach "$COMMIT_DESDE"; then terminar abortada "$1 Sigue funcionando la versión anterior."
            else terminar fallida "$1 Sigue funcionando la versión anterior, pero su código no se pudo reponer."; fi ;;
        parada|corte)
            if revertir; then terminar revertida "$1 Se volvió a la versión anterior."
            else terminar fallida "$1 No se pudo volver sola a la versión anterior: hay que revisarlo en el servidor."; fi ;;
    esac
    exit 1
}
al_salir() { [[ "$EN_MARCHA" == 0 ]] || fallar "La actualización se interrumpió."; }

# Anota en disco hasta dónde se llegó, para poder seguir o deshacer tras un corte de luz.
fase() {
    FASE="$1"
    if [[ "$1" == nada ]]; then rm -f "$PUNTO"; return; fi
    ( umask 077; declare -p FASE COMMIT_DESDE MIGRACIONES VOLCADO_CORTE RESPALDO | sed 's/^declare --/declare -g --/' > "$PUNTO.nuevo" )
    sync "$PUNTO.nuevo"; mv -f "$PUNTO.nuevo" "$PUNTO"
}

# ── Docker ──────────────────────────────────────────────────────────────────
compose() { docker compose "$@" </dev/null >>"$REGISTRO" 2>&1; }
migraciones() { docker compose exec -T db psql -U bingo -d bingo -tAc "SELECT string_agg(nombre, ',' ORDER BY nombre) FROM migraciones" </dev/null 2>>"$REGISTRO"; }

# Volcado que además se puede leer. Sin «grep -q»: cortaría la tubería y pipefail lo daría por fallido.
volcar() {
    ( umask 077; docker compose exec -T db pg_dump -U bingo -d bingo -Fc </dev/null > "$1" 2>>"$REGISTRO" ) &&
        [[ -s "$1" ]] &&
        docker compose exec -T db pg_restore --list < "$1" 2>>"$REGISTRO" | grep 'TABLE DATA public cartones' >/dev/null
}

restaurar() {
    [[ -s "$1" ]] || return 1
    anotar "Restaurando la base desde $(basename "$1")"
    # La base que hay solo se quita cuando la copia ya está restaurada entera al lado.
    restaurar_aparte "$1" &&
        borrar_base bingo &&
        compose exec -T db psql -v ON_ERROR_STOP=1 -U bingo -d postgres -c 'ALTER DATABASE bingo_copia RENAME TO bingo'
}
borrar_base() { compose exec -T db dropdb --if-exists --force -U bingo --maintenance-db=postgres "$1"; }
restaurar_aparte() {
    borrar_base bingo_copia &&
        compose exec -T db createdb -U bingo --maintenance-db=postgres bingo_copia &&
        docker compose exec -T db pg_restore --exit-on-error -U bingo -d bingo_copia < "$1" >>"$REGISTRO" 2>&1
}

# La interfaz es la única puerta de entrada: no se abre hasta que la API de la versión $1 funciona. Así nadie guarda
# nada en una versión que quizá haya que quitar.
levantar() {
    compose up -d --no-build --force-recreate --wait --wait-timeout 180 api && api_sana "$1" &&
        compose run --rm --no-deps -T web nginx -t &&
        compose up -d --no-build --force-recreate --wait --wait-timeout 60 web
}

# El servicio $1 corre la imagen de la versión $2, no otra que se llame igual.
corre_imagen() {
    local contenedor
    contenedor="$(docker compose ps -q "$1" </dev/null 2>>"$REGISTRO")" && [[ -n "$contenedor" ]] &&
        [[ "$(docker inspect -f '{{.Image}}' "$contenedor")" == "$(docker image inspect -f '{{.Id}}' "bingo-web-$1:$2")" ]]
}
api_sana() { corre_imagen api "$1" && [[ "$(docker compose exec -T api api version </dev/null 2>>"$REGISTRO")" == "$1" ]]; }

# La versión $1 responde también pasando por la interfaz.
sana() {
    local i
    api_sana "$1" && corre_imagen web "$1" || return 1
    for i in 1 2 3 4 5; do
        if compose exec -T web wget -qO /dev/null http://127.0.0.1/healthz; then return 0; fi
        sleep "${BINGO_ESPERA:-2}"
    done
    return 1
}

revertir() {
    local actuales
    anotar "Volviendo a $DESDE"
    compose stop web api || true
    # Si la versión nueva llegó a cambiar la base, se repone tal como estaba en el momento del corte.
    if [[ "$FASE" == corte ]] && { ! actuales="$(migraciones)" || [[ "$actuales" != "$MIGRACIONES" ]]; }; then
        restaurar "$VOLCADO_CORTE" || return 1
    fi
    git checkout -q --detach "$COMMIT_DESDE" && fijar_version "$DESDE" && levantar "$DESDE" && sana "$DESDE"
}

# ── Versiones ───────────────────────────────────────────────────────────────
# Con --prune, una etiqueta retirada del repositorio desaparece también aquí. Una movida de sitio da error: no se acepta.
traer_etiquetas() {
    timeout 90 git fetch -q --prune --no-tags origin '+refs/heads/main:refs/remotes/origin/main' 'refs/tags/*:refs/tags/*' >>"$REGISTRO" 2>&1
}

comprobar_versiones() {
    local error="" version="" commit="" fecha="" notas="" instalada candidata
    instalada="$(leer_env BINGO_VERSION)"
    traer_etiquetas || error="No se pudo consultar el repositorio."
    # La más alta que ya se puede descargar: entre la etiqueta y sus imágenes pasan unos minutos.
    while read -r candidata; do
        if [[ "$candidata" == "$instalada" ]] || imagenes_publicadas "$candidata"; then version="$candidata"; break; fi
        error="${error:-La versión $candidata todavía no se puede descargar. Prueba en unos minutos.}"
    done < <(git tag --merged refs/remotes/origin/main --list 'v*' 2>/dev/null | grep -E "$FORMA_DE_VERSION" | sort -rV | sed 5q)
    if [[ -n "$version" ]]; then
        commit="$(git rev-parse "refs/tags/$version^{commit}")"
        fecha="$(git log -1 --format=%cI "$commit")"
        notas="$(git tag -l --format='%(contents:subject)%0a%(contents:body)' "$version")"
    fi
    guardar_json disponible.json "{\"version\":\"$version\",\"commit\":\"$commit\",\"fecha\":\"$fecha\",\"notas\":$(json_texto "${notas:0:4000}"),\"comprobado_en\":\"$(ahora)\",\"error\":\"$error\"}"
    anotar "Publicada: ${version:-ninguna}. ${error}"
}

# ── Actualizar ──────────────────────────────────────────────────────────────
actualizar() { # version codigo origen
    local fecha libre carpeta commit
    HASTA="$1" CODIGO="$2" ORIGEN="$3" INICIO="$(ahora)" DESDE="$(leer_env BINGO_VERSION)"
    fecha="$(date +%Y%m%d-%H%M%S)"
    REGISTRO="$DIR_REGISTROS/actualizar-$fecha.log"
    ( umask 077; : > "$REGISTRO" )
    # Lo que no tenga forma de versión no se escribe en ningún sitio.
    [[ "$HASTA" =~ $FORMA_DE_VERSION ]] || HASTA="no válida"
    EN_MARCHA=1

    paso comprobar
    [[ "$HASTA" != "no válida" ]] || fallar "La versión pedida no es válida."
    docker compose version >/dev/null 2>&1 || fallar "Docker no responde."
    COMMIT_DESDE="$(git rev-parse HEAD)"
    git diff --quiet HEAD -- || fallar "Hay archivos del sistema cambiados a mano en el servidor."
    traer_etiquetas || fallar "No se pudo consultar el repositorio."
    commit="$(git rev-parse -q --verify "refs/tags/$HASTA^{commit}")" || fallar "Esa versión no existe."
    git merge-base --is-ancestor "$commit" refs/remotes/origin/main || fallar "Esa versión no está publicada en la rama principal."
    [[ "$commit" != "$COMMIT_DESDE" ]] || fallar "Esa versión ya está instalada."
    git merge-base --is-ancestor "$COMMIT_DESDE" "$commit" || fallar "Esa versión es anterior a la instalada."
    # También por número: una etiqueta menor puede estar puesta más adelante en la rama.
    if [[ "$DESDE" =~ $FORMA_DE_VERSION ]]; then
        [[ "$DESDE" != "$HASTA" && "$(printf '%s\n' "$DESDE" "$HASTA" | sort -V | tail -n 1)" == "$HASTA" ]] ||
            fallar "Esa versión es anterior a la instalada."
    fi
    imagenes_publicadas "$HASTA" || fallar "Esa versión todavía no se puede descargar. Prueba en unos minutos."

    paso espacio
    for carpeta in "$DIR_RESPALDOS" "$(docker info -f '{{.DockerRootDir}}' 2>/dev/null || echo /)"; do
        libre="$(df -Pm "$carpeta" | awk 'NR==2 {print $4}')" || fallar "No se pudo medir el espacio en disco."
        (( libre >= MINIMO_MB )) || fallar "Falta espacio en disco: quedan $libre MB y hacen falta $MINIMO_MB."
    done

    paso respaldo
    VOLCADO="$DIR_RESPALDOS/bingo-web-pre-actualizar-$fecha.dump"
    VOLCADO_CORTE="$DIR_RESPALDOS/bingo-web-pre-actualizar-$fecha.corte.dump"
    volcar "$VOLCADO" || fallar "El respaldo de la base falló."
    restaurar_aparte "$VOLCADO" && borrar_base bingo_copia || fallar "El respaldo de la base no se pudo restaurar en una base de prueba."
    ( umask 077; tar -czf "${VOLCADO%.dump}.tar.gz" --exclude=node_modules -C .. . 2>>"$REGISTRO" ) || fallar "El respaldo del código falló."
    tar -tzf "${VOLCADO%.dump}.tar.gz" >/dev/null 2>>"$REGISTRO" || fallar "El respaldo del código no se puede leer."
    RESPALDO="$(basename "$VOLCADO")"
    MIGRACIONES="$(migraciones)" && [[ -n "$MIGRACIONES" ]] || fallar "No se pudo leer el estado de la base."

    paso traer
    fase codigo
    git checkout -q --detach "$commit" 2>>"$REGISTRO" || fallar "No se pudo traer la versión."
    solo_despliegue >>"$REGISTRO" 2>&1 || anotar "Aviso: no se pudo quitar de la carpeta el código que ya no hace falta."

    paso construir
    # El paso conserva su nombre: lo conocen la API y las pantallas de versiones anteriores.
    traer_imagenes "$HASTA" "$commit" >>"$REGISTRO" 2>&1 || fallar "No se pudo descargar la versión nueva."

    paso recrear
    fase parada
    # Desde aquí nadie puede escribir: este volcado tiene lo último y es el que se repone si hace falta.
    compose stop web api || fallar "No se pudo detener la versión anterior."
    volcar "$VOLCADO_CORTE" || fallar "El respaldo del momento del corte falló."
    fase corte
    fijar_version "$HASTA"
    levantar "$HASTA" || fallar "La versión nueva no arrancó."

    paso salud
    sana "$HASTA" || fallar "La versión nueva no responde bien."

    # A partir de aquí la actualización vale: un fallo al limpiar solo se anota.
    paso limpiar
    EN_MARCHA=0
    fase nada
    limpiar || anotar "Aviso: no se pudo limpiar todo."
    terminar correcta "Instalada la versión $HASTA."
    comprobar_versiones
}

limpiar() {
    local imagen sobran viejo
    docker image ls --format '{{.Repository}}:{{.Tag}}' | { grep -E '^bingo-web-(api|web):' || true; } | while read -r imagen; do
        [[ "${imagen#*:}" == "$HASTA" || "${imagen#*:}" == "$DESDE" ]] || docker image rm "$imagen" >>"$REGISTRO" 2>&1 || true
    done
    # El nombre lleva la fecha: en orden alfabético, los primeros son los más viejos.
    sobran="$(find "$DIR_RESPALDOS" -maxdepth 1 -name 'bingo-web-pre-actualizar-*.tar.gz' | sort | head -n "-$SE_CONSERVAN")"
    while read -r viejo; do
        [[ -n "$viejo" ]] || continue
        rm -f -- "$viejo" "${viejo%.tar.gz}.dump" "${viejo%.tar.gz}.corte.dump"
    done <<< "$sobran"
    find "$DIR_REGISTROS" -maxdepth 1 -name 'actualizar-*.log' | sort | head -n "-$SE_CONSERVAN" | while read -r viejo; do rm -f -- "$viejo"; done
}

# Tras un corte de luz a mitad: con el bloqueo tomado, seguro que no corre nadie. Termina lo que estaba acabado y, si no,
# vuelve a la versión anterior desde el punto anotado.
cerrar_interrumpida() {
    local previo motivo="El servidor se apagó o reinició a mitad de la actualización."
    previo="$(cat "$DIR_BUZON/estado/estado.json" 2>/dev/null)" || return 0
    [[ "$previo" == *'"en_curso":true'* ]] || return 0
    CODIGO="$(json_campo "$previo" codigo)" ORIGEN="$(json_campo "$previo" origen)" INICIO="$(json_campo "$previo" inicio)"
    DESDE="$(json_campo "$previo" desde)" HASTA="$(json_campo "$previo" hasta)" PASO=recrear
    REGISTRO="$DIR_REGISTROS/actualizar-$(date +%Y%m%d-%H%M%S).log"
    ( umask 077; : > "$REGISTRO" )
    # shellcheck source=/dev/null
    [[ ! -f "$PUNTO" ]] || source "$PUNTO"
    compose up -d --no-build --no-deps --wait --wait-timeout 180 db || true
    if [[ "$FASE" == nada ]]; then
        # Sin punto: o no se había cambiado nada, o ya solo faltaba limpiar.
        if [[ "$(leer_env BINGO_VERSION)" == "$HASTA" ]]; then terminar correcta "Instalada la versión $HASTA."
        else terminar abortada "$motivo No se cambió nada."; fi
    elif [[ "$FASE" == corte && "$(leer_env BINGO_VERSION)" == "$HASTA" ]] && fijar_version "$HASTA" && levantar "$HASTA" && sana "$HASTA"; then
        terminar correcta "$motivo Al volver se terminó de instalar la versión $HASTA."
    elif [[ "$FASE" == codigo ]] && git checkout -q --detach "$COMMIT_DESDE"; then
        terminar abortada "$motivo Sigue funcionando la versión anterior."
    elif [[ "$FASE" != codigo ]] && revertir; then
        terminar revertida "$motivo Se volvió a la versión anterior."
    else
        terminar fallida "$motivo No se pudo recuperar solo: hay que revisarlo en el servidor."
    fi
    PASO="" ESTADO_DE_PASO=() FASE=nada REGISTRO=/dev/null
}

atender_pedidos() {
    local pedido texto codigo version
    if [[ -e "$DIR_BUZON/pedido/comprobar.json" || -L "$DIR_BUZON/pedido/comprobar.json" ]]; then
        rm -f -- "$DIR_BUZON/pedido/comprobar.json"
        comprobar_versiones
    fi
    pedido="$DIR_BUZON/pedido/actualizar.json"
    [[ -e "$pedido" || -L "$pedido" ]] || return 0
    # Lo escribe la aplicación web: no se confía en él. Se lee poco, se borra y se valida.
    texto=""
    if [[ -f "$pedido" && ! -L "$pedido" ]]; then texto="$(timeout 5 head -c 1000 -- "$pedido" | tr -d '\000')" || texto=""; fi
    rm -f -- "$pedido"
    codigo="$(json_campo "$texto" codigo)" version="$(json_campo "$texto" version)"
    if [[ ! "$codigo" =~ ^p-[a-z0-9-]{1,38}$ ]]; then anotar "Pedido no válido: descartado."; return 0; fi
    actualizar "$version" "$codigo" panel
}

main() {
    [[ $# -eq 1 ]] || { sed -n '2,9s/^# \{0,1\}//p' actualizar.sh >&2; exit 2; }
    [[ -f .env ]] || { echo "Falta despliegue/.env: primero corre instalar.sh." >&2; exit 1; }
    mkdir -p "$DIR_BUZON/estado" "$DIR_REGISTROS"
    ( umask 077; mkdir -p "$DIR_RESPALDOS" )
    exec 9>"$DIR_BUZON/bloqueo"
    flock -w "${BINGO_BLOQUEO:-120}" 9 || { echo "Ya hay una actualización en curso." >&2; exit 1; }
    trap al_salir EXIT
    trap 'exit 143' INT TERM HUP
    cerrar_interrumpida
    case "$1" in
        --comprobar) comprobar_versiones ;;
        --pedidos) atender_pedidos ;;
        *) actualizar "$1" "c-$(date -u +%Y%m%d-%H%M%S)" comando ;;
    esac
}

# Todo está en funciones: bash ya lo leyó entero cuando la versión nueva sustituye a este mismo archivo.
main "$@"; exit
