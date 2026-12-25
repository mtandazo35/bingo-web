# Funciones que comparten instalar.sh y actualizar.sh. Se lee con «source», desde la carpeta despliegue/.

FORMA_DE_VERSION='^v[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$'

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
