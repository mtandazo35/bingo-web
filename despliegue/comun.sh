# Funciones que comparten instalar.sh y actualizar.sh. Se lee con «source», desde la carpeta despliegue/.

FORMA_DE_VERSION='^v[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'
# Donde GitHub deja las imágenes de cada versión (.github/workflows/imagenes.yml): <esto>-api y <esto>-web.
IMAGENES="${BINGO_IMAGENES:-ghcr.io/mtandazo35/bingo-web}"

leer_env() { sed -n "s/^$1=//p" .env | tail -n 1; }

# Cambia una variable de .env sin dejarlo nunca a medias.
fijar_env() {
    ( umask 077
      { grep -v "^$1=" .env || true; printf '%s=%s\n' "$1" "$2"; } > .env.nuevo
      mv -f .env.nuevo .env )
}

version_del_codigo() {
    local version
    version="$(git describe --tags --exact-match --match 'v*' 2>/dev/null)" || version=desarrollo
    [[ "$version" =~ $FORMA_DE_VERSION ]] || version=desarrollo
    printf '%s' "$version"
}

# Deja en .env la versión $1 y su commit: de ahí salen el nombre de las imágenes y lo que dice la API.
fijar_version() {
    fijar_env BINGO_VERSION "$1"
    fijar_env BINGO_COMMIT "$(git rev-parse HEAD 2>/dev/null || echo desconocido)"
    fijar_env BINGO_FECHA "$(git log -1 --format=%cI 2>/dev/null || true)"
}

# ¿Están ya las dos imágenes de la versión $1? Tardan unos minutos en salir después de la etiqueta.
imagenes_publicadas() {
    local parte
    for parte in api web; do
        timeout 60 docker manifest inspect "$IMAGENES-$parte:$1" </dev/null >/dev/null 2>&1 || return 1
    done
}
commit_de_imagen() { docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$1" 2>/dev/null || true; }

# Descarga las imágenes de la versión $1 y las deja con el nombre que usa compose.yml. Deben decir que
# salieron del commit $2, el de la etiqueta: evita mezclar versiones, no protege de quien pueda escribir en el registro.
traer_imagenes() {
    local parte publicada propia
    for parte in api web; do
        publicada="$IMAGENES-$parte:$1"; propia="bingo-web-$parte:$1"
        [[ "$(commit_de_imagen "$propia")" != "$2" ]] || continue
        timeout 1200 docker pull -q "$publicada" </dev/null || return 1
        if [[ "$(commit_de_imagen "$publicada")" != "$2" ]]; then
            echo "$publicada no se construyó del commit de esta versión: no se usa." >&2
            docker image rm "$publicada" >/dev/null || true
            return 1
        fi
        docker tag "$publicada" "$propia" && docker image rm "$publicada" >/dev/null || return 1
    done
}

# El código ya va dentro de las imágenes: de las carpetas, en el servidor solo queda despliegue/ (y los archivos sueltos de
# la raíz). El modo va por configuración, que el git de Ubuntu 22.04 no lo admite en «set». NUNCA «sparse-checkout init»:
# por un instante deja solo la raíz y borra despliegue/ con su .env, donde está la clave de la base.
solo_despliegue() { git -C .. config core.sparseCheckoutCone true && git -C .. sparse-checkout set despliegue; }

# Puerto de una instalación nueva: el 80 si se entra directo; el 8080 si solo escucha aquí, porque el 80 es del proxy.
puerto_inicial() { if [[ "$1" == 127.0.0.1 ]]; then echo 8080; else echo 80; fi; }

# Dirección de este servidor en la red: la que usa para salir.
ip_del_servidor() {
    local ip
    ip="$(ip -4 route get 1.1.1.1 2>/dev/null | sed -n 's/.* src \([0-9.]*\).*/\1/p')" || true
    [[ -n "$ip" ]] || ip="$(hostname -I 2>/dev/null | cut -d' ' -f1)" || true
    printf '%s' "${ip:-IP_DEL_SERVIDOR}"
}

# Lo último que se ve al instalar: por dónde se entra y con qué cuenta. Sin usuario, la cuenta ya existía.
mostrar_resumen() { # usuario clave
    local escucha puerto publica interna raya="============================================================"
    escucha="$(leer_env WEB_BIND)"; puerto="$(leer_env WEB_PORT)"; publica="$(leer_env PUBLIC_URL)"
    [[ "$escucha" != 0.0.0.0 ]] || escucha="$(ip_del_servidor)"
    interna="http://$escucha"; [[ "$puerto" == 80 ]] || interna+=":$puerto"
    printf '\n%s\n  BINGO WEB INSTALADO\n%s\n\n' "$raya" "$raya"
    printf '  Entrar:    %s\n' "${publica:-$interna}"
    if [[ -n "$1" ]]; then
        printf '  Usuario:   %s\n  Clave:     %s\n\n' "$1" "$2"
        printf '  Guarda la clave ahora: no se vuelve a mostrar.\n'
    else
        printf '  Usuario y clave: los que ya tenías.\n\n'
    fi
    if [[ "$escucha" == 127.0.0.1 ]]; then
        printf '  Solo escucha en este servidor: apunta tu proxy con HTTPS a %s\n' "$interna"
    elif [[ -n "$publica" ]]; then
        printf '  Tu proxy debe apuntar a %s\n' "$interna"
    fi
    printf '\n%s\n' "$raya"
}
