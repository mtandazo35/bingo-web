#!/usr/bin/env bash
# Prueba despliegue/actualizar.sh con un repositorio git de verdad y un Docker simulado, sin tocar nada del equipo.
# Lo simulado no demuestra que Docker haga su parte: eso lo prueba scripts/probar-docker.sh.
set -Eeuo pipefail
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
# Sin decir cuál, corre las siete secciones a la vez, cada una en su carpeta.
if [[ $# == 0 ]]; then
    procesos=(); malas=0
    for n in 1 2 3 4 5 6 7; do bash "${BASH_SOURCE[0]}" "$n" > "$T/$n" 2>&1 & procesos+=($!); done
    for n in 1 2 3 4 5 6 7; do wait "${procesos[n-1]}" || malas=$((malas + 1)); cat "$T/$n"; done
    echo; if (( malas )); then echo "$malas secciones con fallos"; exit 1; fi; echo "Todo bien"; exit
fi
fallos=0
bien() { echo "  ✓ $1"; }
mal() { echo "  ✗ $1"; fallos=$((fallos + 1)); }
es() { if [[ "$2" == "$3" ]]; then bien "$1"; else mal "$1: «$2» en vez de «$3»"; fi; }

export GIT_CONFIG_GLOBAL="$T/gitconfig" GIT_CONFIG_NOSYSTEM=1
git config --global user.name Prueba; git config --global user.email prueba@ejemplo.test
git config --global init.defaultBranch main; git config --global advice.detachedHead false

# ── Docker simulado: imágenes, contenedores y base son archivos de $FALSO ──
mkdir -p "$T/bin"
cat > "$T/bin/docker" <<'D'
#!/usr/bin/env bash
F="$FALSO"; todo="$*"; echo "$*" >> "$F/ordenes"
version() { sed -n 's/^BINGO_VERSION=//p' .env; }
case "$*" in
    "compose version") ;;
    "info "*) echo / ;;
    # Las imágenes publicadas llevan el commit de su etiqueta, salvo que la prueba diga otra cosa en «ajena».
    "manifest inspect "*) v="${*: -1}"; v="${v##*:}"; [[ "$v" != "$(cat "$F/aun-no")" ]] ;;
    "pull -q "*) v="${*: -1}"; v="${v##*:}"; [[ "$v" != "$(cat "$F/no-descarga")" ]] || exit 1
        if [[ "$v" == "$(cat "$F/ajena")" ]]; then echo otro; else git rev-parse "$v^{commit}"; fi > "$F/bajada-$v" ;;
    "tag "*) v="$3"; [[ "$2" == ejemplo.test/bingo-*":${v##*:}" ]] || exit 1; cp "$F/bajada-${v##*:}" "$F/imagen-${v##*:}" ;;
    "image inspect -f {{index "*" ejemplo.test/"*) cat "$F/bajada-${todo##*:}" ;;
    "image inspect -f {{index "*) cat "$F/imagen-${todo##*:}" 2>/dev/null ;;
    "image rm ejemplo.test/"*) ;;
    "compose stop web api") rm -f "$F/corre" "$F/abierta"; [[ ! -s "$F/no-para" ]] || exit 1 ;;
    "compose up "*" db") ;;
    "compose run --rm --no-deps -T web nginx -t") ;;
    "compose up "*" web") cp "$F/corre" "$F/abierta" ;;
    "compose up "*" api")
        v="$(version)"; [[ -e "$F/imagen-$v" ]] || exit 1
        [[ "$v" != "$(cat "$F/luz")" ]] || { : > "$F/luz"; echo "$v" > "$F/corre"; kill -9 $PPID; exit 1; }
        [[ "$v" != "$(cat "$F/migra-mal")" ]] || { echo "m1,m2-a-medias|roto" > "$F/base"; exit 1; }
        [[ "$v" != "$(cat "$F/no-arranca")" ]] || exit 1
        echo "$v" > "$F/corre" ;;
    "compose ps -q "*) echo "contenedor-${*: -1}" ;;
    "inspect "*) echo "sha-$(cat "$F/corre")" ;;
    "image inspect "*) v="${*: -1}"; echo "sha-${v#*:}" ;;
    "image ls "*) for i in "$F"/imagen-*; do echo "bingo-web-api:${i##*imagen-}"; echo "bingo-web-web:${i##*imagen-}"; done; echo otra:1 ;;
    "image rm "*) v="${*: -1}"; rm -f "$F/imagen-${v#*:}" ;;
    "compose exec -T api api version") cat "$F/corre" ;;
    "compose exec -T web wget "*) [[ -e "$F/corre" && "$(cat "$F/corre")" != "$(cat "$F/no-responde")" ]] ;;
    "compose exec -T db pg_dump "*)
        n=$(( $(cat "$F/volcados") + 1 )); echo $n > "$F/volcados"; [[ $n != "$(cat "$F/volcado-malo")" ]] || exit 1
        cat "$F/base"
        # Alguien usa el sistema mientras se construye: solo el volcado del corte lo tiene.
        [[ $n != 1 ]] || echo "m1|datos+1" > "$F/base" ;;
    "compose exec -T db pg_restore --list") cat >/dev/null; for i in $(seq 9000); do echo "TABLE DATA public cartones"; done ;;
    "compose exec -T db pg_restore "*" bingo_copia") cat > "$F/copia"; [[ ! -s "$F/restaura-mal" ]] || exit 1 ;;
    "compose exec -T db dropdb "*" bingo_copia") rm -f "$F/copia" ;;
    "compose exec -T db dropdb "*" bingo") rm -f "$F/base" ;;
    "compose exec -T db createdb "*" bingo_copia") : > "$F/copia" ;;
    "compose exec -T db psql "*"ALTER DATABASE bingo_copia RENAME TO bingo") mv "$F/copia" "$F/base" ;;
    "compose exec -T db psql "*) cut -d'|' -f1 "$F/base" ;;
    *) echo "orden sin simular: $*" >&2; exit 99 ;;
esac
D
chmod +x "$T/bin/docker"
export BINGO_IMAGENES=ejemplo.test/bingo
export PATH="$T/bin:$PATH" BINGO_ESPERA=0 BINGO_MINIMO_MB=1 BINGO_BLOQUEO=1

publicar() { ( cd "$T/fuente"; echo "$1" > despliegue/VERSION; mkdir -p api; echo "$1" > api/codigo.go; git add -A; git commit -qm "$1"; git tag -a "$1" -m "Notas de $1" -m "Con \"comillas\", \\barra y tilde á"; git push -q origin main --tags ); }

preparar() { # deja instalada v1.0.0 y publicada v1.1.0
    rm -rf "$T/remoto.git" "$T/fuente" "$T/sitio" "$T/falso" "$T/buzon" "$T/reg" "$T/res"
    mkdir -p "$T/falso" "$T/buzon/pedido"
    git init -q --bare "$T/remoto.git"; git clone -q "$T/remoto.git" "$T/fuente" 2>/dev/null
    mkdir "$T/fuente/despliegue"; cp "$raiz"/despliegue/{actualizar,comun}.sh "$T/fuente/despliegue/"
    printf '.env\n.env.nuevo\n' > "$T/fuente/.gitignore"
    publicar v1.0.0
    git clone -q "$T/remoto.git" "$T/sitio"; ( cd "$T/sitio" && git checkout -q --detach v1.0.0 )
    publicar v1.1.0
    printf 'DB_CLAVE=secreto-de-prueba\nBINGO_VERSION=v1.0.0\nBINGO_COMMIT=%s\n' "$(git -C "$T/sitio" rev-parse HEAD)" > "$T/sitio/despliegue/.env"
    export FALSO="$T/falso" BINGO_ACTUALIZACION="$T/buzon" BINGO_REGISTROS="$T/reg" BINGO_RESPALDOS="$T/res"
    for i in aun-no no-descarga ajena no-arranca no-responde migra-mal volcado-malo restaura-mal no-para luz ordenes; do : > "$FALSO/$i"; done
    echo 0 > "$FALSO/volcados"; echo v1.0.0 > "$FALSO/corre"; echo v1.0.0 > "$FALSO/abierta"; touch "$FALSO/imagen-v1.0.0"; echo "m1|datos" > "$FALSO/base"
}
correr() { bash "$T/sitio/despliegue/actualizar.sh" "$@" > "$T/salida" 2>&1 && codigo=0 || codigo=$?; }
estado() { python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d[sys.argv[2]])' "$T/buzon/estado/${2:-estado}.json" "$1"; }
sigue_la_anterior() {
    es "corre la anterior, abierta" "$(cat "$FALSO/corre" "$FALSO/abierta" | tr '\n' ' ')" "v1.0.0 v1.0.0 "
    es "código anterior" "$(cat "$T/sitio/despliegue/VERSION")" v1.0.0
    es ".env anterior" "$(sed -n 's/^BINGO_VERSION=//p' "$T/sitio/despliegue/.env")" v1.0.0
}

seccion_1() {
echo "Correcta, pedida desde la pantalla"
preparar; echo '{"codigo":"p-1","version":"v1.1.0"}' > "$T/buzon/pedido/actualizar.json"; correr --pedidos
es salida "$codigo" 0; es resultado "$(estado resultado)" correcta; es código "$(estado codigo)" p-1
es "corre la nueva" "$(cat "$FALSO/corre")" v1.1.0; es "código nuevo" "$(cat "$T/sitio/despliegue/VERSION")" v1.1.0
es "clave intacta" "$(grep -c '^DB_CLAVE=secreto-de-prueba$' "$T/sitio/despliegue/.env")" 1
es ".env solo lo lee su dueño" "$(stat -c %a "$T/sitio/despliegue/.env")" 600
es "pedido retirado" "$(ls "$T/buzon/pedido")" ""
es "pasos hechos" "$(estado pasos | grep -o "'hecho'" | wc -l)" 8
es "el estado lo puede leer la API" "$(stat -c %a "$T/buzon/estado/estado.json")" 644
es "respaldo reservado" "$(stat -c %a "$T"/res/*.tar.gz)" 600
es "solo queda despliegue" "$(ls "$T/sitio")" despliegue
es "sin nada a medias en git" "$(git -C "$T/sitio" status --short)" ""
es "sin construir" "$(grep -c build "$FALSO/ordenes" | tr -d '\n'; grep -c -- --no-build "$FALSO/ordenes")" 22
es "sin secretos en el estado" "$(cat "$T"/buzon/estado/*.json "$T"/reg/* | grep -c secreto || true)" 0
es "los datos siguen" "$(cat "$FALSO/base")" "m1|datos+1"
}

seccion_2() {
echo "Comprobar versiones"
preparar; publicar v1.10.0; publicar v1.9.0; correr --comprobar
es "la mayor, no la última" "$(estado version disponible)" v1.10.0
es "notas con comillas" "$(estado notas disponible | tail -n 1)" 'Con "comillas", \barra y tilde á'
preparar; publicar v1.2.0; echo v1.2.0 > "$FALSO/aun-no"; correr --comprobar
es "sin imágenes todavía: ofrece la de antes" "$(estado version disponible)" v1.1.0
es "y lo dice" "$(estado error disponible)" "La versión v1.2.0 todavía no se puede descargar. Prueba en unos minutos."
correr v1.2.0; es "y no la instala" "$(estado mensaje)" "Esa versión todavía no se puede descargar. Prueba en unos minutos. No se cambió nada."; sigue_la_anterior
rm -rf "$T/remoto.git"; correr --comprobar
es "sin repositorio lo dice" "$(estado error disponible)" "No se pudo consultar el repositorio."
}

seccion_3() {
echo "Rechazos: no cambia nada"
for v in 'v9.9.9' 'v1.0.0' '../../etc' 'v1.1.0;id' '$(id)' 'main' ''; do
    preparar; correr "$v"; es "«$v» rechazada" "$(estado resultado)" abortada
    es "sin tocar Docker" "$(grep -cE 'stop|up|build|dump' "$FALSO/ordenes" || true)" 0
done
preparar; correr v1.1.0; correr v1.0.0; es "anterior rechazada" "$(estado mensaje)" "Esa versión es anterior a la instalada. No se cambió nada."
preparar; ( cd "$T/fuente"; git checkout -qb aparte; git commit -q --allow-empty -m x; git tag v2.0.0; git push -q origin v2.0.0 )
correr v2.0.0; es "fuera de main" "$(estado mensaje)" "Esa versión no está publicada en la rama principal. No se cambió nada."
preparar; echo x >> "$T/sitio/despliegue/VERSION"; correr v1.1.0; es "cambios a mano" "$(estado resultado)" abortada; es "y se respetan" "$(tail -n1 "$T/sitio/despliegue/VERSION")" x
preparar; BINGO_MINIMO_MB=999999999 correr v1.1.0; es "sin espacio" "$(estado paso_fallido)" espacio; sigue_la_anterior

preparar; publicar v0.9.0; correr v0.9.0; es "número menor puesto más adelante" "$(estado mensaje)" "Esa versión es anterior a la instalada. No se cambió nada."
preparar; correr --comprobar; ( cd "$T/fuente"; git push -q origin :refs/tags/v1.1.0 ); correr v1.1.0; es "etiqueta retirada" "$(estado mensaje)" "Esa versión no existe. No se cambió nada."
}

seccion_4() {
echo "Pedidos manipulados"
for p in '{"codigo":"../x","version":"v1.1.0"}' 'basura' ''; do
    preparar; printf '%s' "$p" > "$T/buzon/pedido/actualizar.json"; correr --pedidos
    es "descartado" "$codigo$(ls "$T/buzon/estado")" 0; sigue_la_anterior
done
preparar; ln -s /etc/passwd "$T/buzon/pedido/actualizar.json"; correr --pedidos; es "enlace descartado" "$(ls "$T/buzon/pedido" "$T/buzon/estado" | grep -c json || true)" 0
preparar; echo '{"codigo":"p-1","version":"v1.1.0\";id"}' > "$T/buzon/pedido/actualizar.json"; correr --pedidos; es "versión manipulada" "$(estado resultado)" abortada; sigue_la_anterior
}

seccion_5() {
echo "Fallos a mitad"
preparar; echo 1 > "$FALSO/volcado-malo"; correr v1.1.0; es "respaldo malo: aborta" "$(estado resultado) $(estado paso_fallido)" "abortada respaldo"; sigue_la_anterior
es "sin detener nada" "$(grep -c stop "$FALSO/ordenes" || true)" 0
for f in no-descarga ajena; do
    preparar; echo v1.1.0 > "$FALSO/$f"; correr v1.1.0; es "$f: aborta" "$(estado resultado) $(estado paso_fallido)" "abortada construir"; sigue_la_anterior
    es "sin detener nada" "$(grep -c stop "$FALSO/ordenes" || true)" 0
done
preparar; echo 2 > "$FALSO/volcado-malo"; correr v1.1.0; es "falla el volcado del corte: vuelve" "$(estado resultado) $(estado paso_fallido)" "revertida recrear"; sigue_la_anterior
for f in no-arranca no-responde; do
    preparar; echo v1.1.0 > "$FALSO/$f"; correr v1.1.0; es "$f: vuelve" "$(estado resultado)" revertida; sigue_la_anterior
    es "sin restaurar, que la base no cambió" "$(grep -c 'RENAME' "$FALSO/ordenes" || true)" 0
    es "nada perdido" "$(cat "$FALSO/base")" "m1|datos+1"
done
preparar; echo x > "$FALSO/restaura-mal"; correr v1.1.0; es "respaldo que no se restaura: aborta" "$(estado resultado) $(estado paso_fallido)" "abortada respaldo"; sigue_la_anterior
preparar; echo x > "$FALSO/no-para"; correr v1.1.0; es "no se detiene del todo: vuelve" "$(estado resultado)" revertida; sigue_la_anterior
preparar; echo v1.1.0 > "$FALSO/no-arranca"; correr v1.1.0; es "no se abrió con la nueva" "$(grep -c 'up .* web$' "$FALSO/ordenes")" 1
preparar; echo v1.1.0 > "$FALSO/migra-mal"; correr v1.1.0; es "migración rota: vuelve" "$(estado resultado)" revertida; sigue_la_anterior
es "base como en el corte" "$(cat "$FALSO/base")" "m1|datos+1"
preparar; echo v1.1.0 > "$FALSO/no-arranca"; rm "$FALSO/imagen-v1.0.0"; correr v1.1.0; es "si tampoco vuelve, lo dice" "$(estado resultado)" fallida
}

seccion_6() {
echo "Interrupciones"
# «luz» mata al script con -9 justo al arrancar la versión nueva.
preparar; echo v1.1.0 > "$FALSO/luz"; correr v1.1.0; es "queda a medias" "$(estado en_curso)" True
correr --comprobar; es "al volver, termina" "$(estado resultado) $(cat "$FALSO/abierta")" "correcta v1.1.0"; es "sin punto pendiente" "$(ls "$T/buzon" | grep -c punto || true)" 0
preparar; echo v1.1.0 > "$FALSO/luz"; correr v1.1.0; echo "m1,m2-a-medias|roto" > "$FALSO/base"; echo v1.1.0 > "$FALSO/no-arranca"
correr --comprobar; es "o vuelve, con su base" "$(estado resultado) $(cat "$FALSO/base")" "revertida m1|datos+1"; sigue_la_anterior
preparar; mkdir -p "$T/buzon/estado"; echo '{"codigo":"p-9","origen":"panel","desde":"v1.0.0","hasta":"v1.1.0","inicio":"2026-01-01T00:00:00Z","fin":null,"en_curso":true}' > "$T/buzon/estado/estado.json"
correr --comprobar; es "antes de cambiar nada" "$(estado codigo) $(estado resultado)" "p-9 abortada"; sigue_la_anterior
preparar; exec 8>"$T/buzon/bloqueo"; flock 8; correr v1.1.0; es "dos a la vez no" "$codigo" 1; exec 8>&-; sigue_la_anterior
}

seccion_7() {
echo "Rotación"
preparar; for i in 1 2 3 4 5 6; do publicar "v1.$((i + 1)).0"; echo 5 > "$FALSO/volcados"; correr "v1.$((i + 1)).0"; es "v1.$((i + 1)).0" "$(estado resultado)" correcta; sleep 1; done
es "cinco respaldos" "$(ls "$T/res" | grep -c 'tar.gz')" 5; es "y sus volcados" "$(ls "$T/res" | grep -c 'dump')" 10
es "cinco registros" "$(ls "$T/reg" | wc -l)" 5
es "quedan la actual y la anterior" "$(ls "$FALSO" | grep imagen | tr '\n' ' ')" "imagen-v1.6.0 imagen-v1.7.0 "
}

"seccion_$1"
exit $(( fallos > 0 ))
