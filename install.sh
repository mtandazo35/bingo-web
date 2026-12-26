#!/usr/bin/env bash
# Instala Bingo web en un servidor Debian o Ubuntu recién puesto: Docker si falta, el código en /root/bingo-web y el
# sistema en marcha.
#
#   curl -fsSL https://raw.githubusercontent.com/mtandazo35/bingo-web/main/install.sh | sudo bash
#
# Se puede repetir: si ya está instalado, solo lo vuelve a levantar; no cambia de versión, ni .env, ni los datos.
# Variables: las de despliegue/instalar.sh (WEB_BIND, WEB_PORT, COOKIE_SECURE, PUBLIC_URL, ADMIN_CORREO) y BINGO_DIR.
set -Eeuo pipefail

REPO="${BINGO_REPO:-mtandazo35/bingo-web}"
DIR="${BINGO_DIR:-/root/bingo-web}"
URL_PUBLICA="${BINGO_URL_PUBLICA:-https://github.com/$REPO.git}"
URL_PRIVADA="${BINGO_URL_PRIVADA:-git@github-bingo-web:$REPO.git}"
export GIT_TERMINAL_PROMPT=0

falla() { echo "ERROR: $*" >&2; exit 1; }
paso() { echo; echo "==> $*"; }

# Todo va en funciones y principal se llama en la última línea: con curl | bash, una descarga cortada no ejecuta nada a
# medias. Las órdenes leen de /dev/null porque, si no, se tragarían el resto del script.

instalar_paquetes() {
    command -v apt-get >/dev/null || falla "este instalador es para Debian y Ubuntu."
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq </dev/null
    apt-get install -y -qq --no-install-recommends git curl ca-certificates openssh-client </dev/null >/dev/null
    docker compose version >/dev/null 2>&1 && return 0
    # Con un Docker ya puesto por otra vía, mezclar paquetes podría parar lo que corre en él.
    ! command -v docker >/dev/null || falla "hay Docker, pero sin el complemento compose. Instálalo y repite."
    paso "Instalando Docker (repositorio oficial)"
    local sistema codigo
    # shellcheck source=/dev/null
    sistema="$(. /etc/os-release; echo "$ID")"; codigo="$(. /etc/os-release; echo "${VERSION_CODENAME:-}")"
    [[ "$sistema" == debian || "$sistema" == ubuntu ]] || falla "instala Docker con su guía oficial y repite."
    install -d -m 755 /etc/apt/keyrings
    curl -fsSL "https://download.docker.com/linux/$sistema/gpg" -o /etc/apt/keyrings/docker.asc
    chmod 644 /etc/apt/keyrings/docker.asc
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$sistema $codigo stable" \
        > /etc/apt/sources.list.d/docker.list
    apt-get update -qq </dev/null
    apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin </dev/null >/dev/null
    systemctl enable --now docker </dev/null
    docker compose version >/dev/null 2>&1 || falla "Docker no quedó funcionando."
}

# Con el repositorio privado, el servidor entra con una llave propia de solo lectura; sirve también para actualizar.
preparar_llave() {
    local llave="$HOME/.ssh/bingo-web" intento
    install -d -m 700 "$HOME/.ssh"
    [[ -f "$llave" ]] || ssh-keygen -q -t ed25519 -N '' -C bingo-web -f "$llave" </dev/null
    if ! grep -qs '^Host github-bingo-web$' "$HOME/.ssh/config"; then
        printf '\nHost github-bingo-web\n    HostName github.com\n    User git\n    IdentityFile %s\n    IdentitiesOnly yes\n    StrictHostKeyChecking accept-new\n' \
            "$llave" >> "$HOME/.ssh/config"
        chmod 600 "$HOME/.ssh/config"
    fi
    tiene_acceso "$URL_PRIVADA" && return 0
    paso "El repositorio es privado: falta dar permiso de lectura a este servidor"
    echo "1. Abre https://github.com/$REPO/settings/keys/new"
    echo "2. Pega esta llave y guarda, sin marcar «Allow write access»:"
    echo; cat "$llave.pub"; echo
    for intento in 1 2 3; do
        { printf 'Pulsa Intro cuando la hayas guardado… ' > /dev/tty && read -r _ < /dev/tty; } 2>/dev/null \
            || falla "guarda la llave en GitHub y repite este mismo comando."
        tiene_acceso "$URL_PRIVADA" && return 0
        echo "GitHub todavía no la acepta (intento $intento de 3)."
    done
    falla "guarda la llave en GitHub y repite este mismo comando."
}
tiene_acceso() { GIT_SSH_COMMAND="ssh -o BatchMode=yes" git ls-remote "$1" HEAD </dev/null >/dev/null 2>&1; }

traer_codigo() {
    local url version
    if [[ ! -d "$DIR/.git" ]]; then
        [[ ! -e "$DIR" || -z "$(ls -A "$DIR")" ]] || falla "$DIR existe y no es una copia de este sistema: no la toco."
        url="$URL_PUBLICA"
        tiene_acceso "$url" || { preparar_llave; url="$URL_PRIVADA"; }
        paso "Descargando el código en $DIR"
        git clone -q "$url" "$DIR" </dev/null
    fi
    # La última versión publicada en main; si aún no hay ninguna, main.
    version="$(git -C "$DIR" tag --list 'v*' --merged origin/main --sort=-v:refname | awk '/^v[0-9]+\.[0-9]+\.[0-9]+$/ && !n++')"
    if [[ -n "$version" ]]; then git -C "$DIR" checkout -q --detach "$version"; fi
    echo "Versión: ${version:-main (todavía no hay ninguna publicada)}"
}

principal() {
    [[ "$(id -u)" == 0 ]] || falla "ejecútalo como root o con sudo."
    export HOME=/root
    [[ -z "${BINGO_HOME:-}" ]] || HOME="$BINGO_HOME"
    paso "Comprobando el servidor"
    instalar_paquetes
    if [[ -f "$DIR/despliegue/.env" ]]; then
        echo "Ya está instalado en $DIR: lo levanto sin cambiar de versión. Se actualiza desde la pantalla «Actualización»."
    else
        traer_codigo
    fi
    paso "Construyendo y levantando (la primera vez tarda unos minutos)"
    bash "$DIR/despliegue/instalar.sh" </dev/null
    if grep -q '^WEB_BIND=127\.0\.0\.1$' "$DIR/despliegue/.env"; then
        echo "Solo escucha en este servidor: apunta aquí tu proxy con HTTPS."
    fi
}

principal
