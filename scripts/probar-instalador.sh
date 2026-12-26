#!/usr/bin/env bash
# Prueba install.sh con git de verdad y apt, Docker y root simulados, sin tocar nada del equipo.
# Que Docker se instale y el sistema arranque solo lo demuestra un servidor (docs/despliegue.md).
set -Eeuo pipefail
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
fallos=0
es() { if [[ "$2" == "$3" ]]; then echo "  ✓ $1"; else echo "  ✗ $1: «$2» en vez de «$3»"; fallos=$((fallos + 1)); fi; }
dice() { if grep -qF -- "$2" "$T/salida"; then echo "  ✓ $1"; else echo "  ✗ $1: no dice «$2»"; fallos=$((fallos + 1)); fi; }

export GIT_CONFIG_GLOBAL="$T/gitconfig" GIT_CONFIG_NOSYSTEM=1
git config --global user.name Prueba; git config --global user.email prueba@ejemplo.test
git config --global init.defaultBranch main; git config --global advice.detachedHead false
mkdir "$T/bin"
printf '#!/bin/sh\necho "${UID_FALSO:-0}"\n' > "$T/bin/id"
# Se tragan la entrada, como los de verdad: si el script no los aísla, se comen el resto de sí mismo.
printf '#!/bin/sh\ncat >/dev/null\n' > "$T/bin/apt-get"
printf '#!/bin/sh\n[ "$1" != manifest ] || case "$3" in *:$SIN_IMAGENES) exit 1 ;; *) exit 0 ;; esac\n[ -z "$SIN_COMPOSE" ]\n' > "$T/bin/docker"
printf '#!/bin/sh\necho "${MAQUINA:-x86_64}"\n' > "$T/bin/uname"
chmod +x "$T/bin/"*
export PATH="$T/bin:$PATH"

preparar() {
    rm -rf "$T/remoto.git" "$T/fuente" "$T/sitio" "$T/casa"; mkdir "$T/casa"
    git init -q --bare "$T/remoto.git"; git clone -q "$T/remoto.git" "$T/fuente" 2>/dev/null
    mkdir "$T/fuente/despliegue"
    cat > "$T/fuente/despliegue/instalar.sh" <<'D'
cd "$(dirname "$0")"; cat >/dev/null; cat VERSION >> ../levantado
[ -f .env ] || echo "WEB_BIND=${WEB_BIND:-127.0.0.1}" > .env
D
    printf '.env\nlevantado\n' > "$T/fuente/.gitignore"
    publicar uno
}
publicar() { ( cd "$T/fuente"; echo "$1" > despliegue/VERSION; mkdir -p api; echo "$1" > api/codigo.go; git add -A; git commit -qm "$1"; [[ "$1" != v* ]] || git tag -a "$1" -m "$1"; git push -q origin main --tags ); }
# Como en la vida real: el script entra por la entrada estándar y sin terminal.
correr() {
    BINGO_URL_PUBLICA="${PUBLICA:-$T/remoto.git}" BINGO_URL_PRIVADA="${PRIVADA:-$T/nada.git}" BINGO_DIR="$T/sitio" BINGO_HOME="$T/casa" \
        setsid -w bash < "${GUION:-$raiz/install.sh}" > "$T/salida" 2>&1 && codigo=0 || codigo=$?
}

echo "Repositorio público"
preparar; correr
es salida "$codigo" 0; es "sin versiones, main" "$(cat "$T/sitio/levantado")" uno
es "sin llave" "$(ls -A "$T/casa")" ""
preparar; publicar v1.9.0; publicar v1.10.0; publicar v1.2.0-beta; publicar suelto; correr
es "la última versión publicada" "$(cat "$T/sitio/levantado")" v1.10.0
es "solo la carpeta despliegue" "$(ls "$T/sitio" | tr '\n' ' ')" "despliegue levantado "
publicar v2.0.0; echo CLAVE=x >> "$T/sitio/despliegue/.env"; correr
es "repetir: salida" "$codigo" 0; es "no cambia de versión" "$(tail -n1 "$T/sitio/levantado")" v1.10.0
es "respeta .env" "$(grep -c CLAVE=x "$T/sitio/despliegue/.env")" 1
preparar; WEB_BIND=0.0.0.0 correr; es "pasa las variables" "$(cat "$T/sitio/despliegue/.env")" WEB_BIND=0.0.0.0

preparar; publicar v1.0.0; publicar v1.1.0; SIN_IMAGENES=v1.1.0 correr
es "recién etiquetada y sin imágenes: la anterior" "$(cat "$T/sitio/levantado")" v1.0.0; es "sin el código" "$(ls -d "$T"/sitio/*/)" "$T/sitio/despliegue/"
preparar; publicar v1.0.0; SIN_IMAGENES='*' correr
es "sin imágenes publicadas, trae el código" "$(ls "$T/sitio" | tr '\n' ' ')" "api despliegue levantado "

echo "Repositorio privado"
preparar; PUBLICA="$T/nada.git" correr
es "sin permiso, se detiene" "$codigo" 1; dice "enseña la llave" "ssh-ed25519 "; dice "dice dónde ponerla" "/settings/keys/new"
es "no deja nada a medias" "$(ls "$T" | grep -c sitio || true)" 0
es "llave reservada" "$(stat -c %a "$T/casa/.ssh/bingo-web")" 600; llave="$(cat "$T/casa/.ssh/bingo-web.pub")"
PUBLICA="$T/nada.git" PRIVADA="$T/remoto.git" correr
es "con permiso, instala" "$codigo $(cat "$T/sitio/levantado")" "0 uno"; es "misma llave" "$(cat "$T/casa/.ssh/bingo-web.pub")" "$llave"
es "una sola entrada en la configuración" "$(grep -c '^Host ' "$T/casa/.ssh/config")" 1

echo "Rechazos"
preparar; MAQUINA=aarch64 correr; es "otro procesador" "$codigo" 1; dice "lo dice" "x86_64"
preparar; UID_FALSO=1000 correr; es "sin root" "$codigo" 1; dice "lo dice" "como root"
preparar; mkdir "$T/sitio"; echo mio > "$T/sitio/nota"; correr; es "carpeta ajena" "$codigo $(cat "$T/sitio/nota")" "1 mio"
preparar; SIN_COMPOSE=1 correr; es "Docker sin compose: no lo toca" "$codigo" 1; dice "lo dice" "sin el complemento compose"
preparar; head -c -12 "$raiz/install.sh" > "$T/cortado"; GUION="$T/cortado" correr; es "descarga cortada: no hace nada" "$(ls "$T" | grep -c sitio || true)" 0

echo "Resumen final"
printf '#!/bin/sh\necho "1.1.1.1 via 192.0.2.1 dev eth0 src 192.0.2.10 uid 0"\n' > "$T/bin/ip"; chmod +x "$T/bin/ip"
resumen() { # .env usuario clave
    mkdir -p "$T/env"; printf "$1" > "$T/env/.env"
    ( cd "$T/env"; source "$raiz/despliegue/comun.sh"; mostrar_resumen "$2" "$3" ) > "$T/salida"
}
resumen 'WEB_BIND=0.0.0.0\nWEB_PORT=8080\nPUBLIC_URL=\n' admin@bingo.local Clave-Prueba-9
dice "la IP del servidor" "Entrar:    http://192.0.2.10:8080"; es "nunca 0.0.0.0" "$(grep -c '0\.0\.0\.0' "$T/salida" || true)" 0
dice usuario "Usuario:   admin@bingo.local"; dice clave "Clave:     Clave-Prueba-9"
resumen 'WEB_BIND=127.0.0.1\nWEB_PORT=8080\nPUBLIC_URL=https://bingo.ejemplo.com\n' a@ejemplo.test x
dice "con dominio, el dominio" "Entrar:    https://bingo.ejemplo.com"; dice "y a dónde va el proxy" "HTTPS a http://127.0.0.1:8080"
resumen 'WEB_BIND=0.0.0.0\nWEB_PORT=8080\nPUBLIC_URL=\n' "" ""; dice "al repetir, sin clave nueva" "los que ya tenías"
resumen 'WEB_BIND=0.0.0.0\nWEB_PORT=80\nPUBLIC_URL=\n' "" ""; es "con el 80, la dirección va sin puerto" "$(sed -n 's/^  Entrar: *//p' "$T/salida")" http://192.0.2.10
puerto() { ( source "$raiz/despliegue/comun.sh"; puerto_inicial "$1" ); }
es "directo, puerto 80" "$(puerto 0.0.0.0)" 80; es "con proxy aquí, 8080" "$(puerto 127.0.0.1)" 8080

echo; if (( fallos )); then echo "$fallos fallos"; exit 1; fi; echo "Todo bien"
