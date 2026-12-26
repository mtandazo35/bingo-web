#!/usr/bin/env bash
# Prueba completa con Docker, systemd y git de verdad: instalar, actualizar, pasar desde una versión que se construía en el
# servidor y volver atrás con una migración rota. INSTALA Y BORRA: solo en una máquina desechable (la usa GitHub).
#   sudo BINGO_DESECHABLE=si bash scripts/probar-docker.sh nueva|antigua
#   nueva: instalación desde cero.   antigua: desde la v1.0.5, con su propio actualizador.
set -Eeuo pipefail
[[ "${BINGO_DESECHABLE:-}" == si && "$(id -u)" == 0 && ! -e /root/bingo-web ]] ||
    { echo "Solo en una máquina desechable, como root y sin Bingo web instalado." >&2; exit 2; }
modo="${1:?nueva o antigua}"
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
T="$(mktemp -d)"; S=/root/bingo-web; buzon=/var/lib/bingo-web/actualizacion
export HOME=/root BINGO_IMAGENES=registro.ejemplo.test:5000/bingo-web
fallos=0
es() { if [[ "$2" == "$3" ]]; then echo "  ✓ $1"; else echo "  ✗ $1: «$2» en vez de «$3»"; fallos=$((fallos + 1)); fi; }
al_fallar() { echo "FALLO en la línea $1"; tail -n 40 /var/log/bingo-web/*.log 2>/dev/null || true; docker ps -a; }
trap 'al_fallar $LINENO' ERR

git config --global user.name Prueba; git config --global user.email prueba@ejemplo.test
git config --global --add safe.directory '*'
# Con HTTPS, como ghcr.io: sin él, «docker manifest inspect» no consulta.
mkdir -p "$T/tls" /etc/docker/certs.d/registro.ejemplo.test:5000
openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=registro.ejemplo.test -addext subjectAltName=DNS:registro.ejemplo.test \
    -keyout "$T/tls/clave.pem" -out "$T/tls/cert.pem" 2>/dev/null
cp "$T/tls/cert.pem" /etc/docker/certs.d/registro.ejemplo.test:5000/ca.crt
echo '127.0.0.1 registro.ejemplo.test' >> /etc/hosts
docker run -d --name registro -p 127.0.0.1:5000:5000 -v "$T/tls:/tls:ro" \
    -e REGISTRY_HTTP_TLS_CERTIFICATE=/tls/cert.pem -e REGISTRY_HTTP_TLS_KEY=/tls/clave.pem registry:2 >/dev/null
# El servicio de systemd también debe mirar en el registro de la prueba.
systemctl set-environment BINGO_IMAGENES="$BINGO_IMAGENES"

git clone -q --bare "$raiz" "$T/remoto.git"
git -C "$T/remoto.git" update-ref refs/heads/main "$(git -C "$raiz" rev-parse HEAD)"
git -C "$T/remoto.git" symbolic-ref HEAD refs/heads/main
git clone -q "$T/remoto.git" "$T/fuente"
publicar() { # version: etiqueta lo que haya en fuente y sube sus imágenes
    local parte
    cd "$T/fuente"; git add -A; git commit -q --allow-empty -m "$1"; git tag -a "$1" -m "Notas de $1"
    bash scripts/construir-imagenes.sh "$BINGO_IMAGENES" "$1" "$(git rev-parse HEAD)" "$(git log -1 --format=%cI)" >/dev/null
    for parte in api web; do
        docker push -q "$BINGO_IMAGENES-$parte:$1" >/dev/null
        # Fuera de aquí: el servidor tiene que descargarlas.
        docker image rm "$BINGO_IMAGENES-$parte:$1" >/dev/null
    done
    git push -q origin main "$1"; cd /
}
sql() { docker exec bingo-web-db-1 psql -U bingo -d bingo -tAc "$1"; }
estado() { python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))[sys.argv[2]])' "$buzon/estado/estado.json" "$1"; }
pedir() { # como la pantalla: deja el pedido y systemd lo atiende
    local i
    echo "{\"codigo\":\"p-$RANDOM\",\"version\":\"$1\"}" > "$T/pedido"; mv "$T/pedido" "$buzon/pedido/actualizar.json"
    for i in $(seq 300); do
        sleep 1
        [[ ! -e "$buzon/pedido/actualizar.json" && -f "$buzon/estado/estado.json" ]] || continue
        [[ "$(estado hasta) $(estado en_curso)" != "$1 False" ]] || return 0
    done
    echo "El servicio no terminó"; systemctl status bingo-web-actualizar.service --no-pager || true; return 1
}
funciona() { # version puerto
    es "corre la $1" "$(docker exec bingo-web-api-1 api version)" "$1"
    es "responde por el puerto $2" "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$2/healthz")" 200
    es "la página abre" "$(curl -s "http://127.0.0.1:$2/" | grep -c '<div id="root">')" 1
    es ".env dice $1" "$(sed -n 's/^BINGO_VERSION=//p' $S/despliegue/.env)" "$1"
}
clave() { sed -n 's/^DB_CLAVE=//p' $S/despliegue/.env | sha256sum; }
solo_despliegue() { es "la clave de la base sigue" "$(clave)" "$clave_inicial"; es "de las carpetas solo queda despliegue" "$(cd $S; ls -d */)" despliegue/; es "git sin cambios" "$(git -C $S status --short)" ""; }

clave_inicial=""
if [[ "$modo" == nueva ]]; then
    publicar v9.0.0
    echo "== Instalación nueva"
    BINGO_URL_PUBLICA="$T/remoto.git" WEB_BIND=0.0.0.0 COOKIE_SECURE=false bash < "$raiz/install.sh" > "$T/salida" 2>&1 || { cat "$T/salida"; exit 1; }
    puerto=80; clave_inicial="$(clave)"
    funciona v9.0.0 80; solo_despliegue
    es "enseña la clave una vez" "$(grep -c 'Clave: ' "$T/salida")" 1
    es "no construyó nada" "$(grep -c 'Construyendo las imágenes' "$T/salida" || true)" 0
else
    echo "== Desde la v1.0.5, que construía en el servidor"
    git clone -q "$T/remoto.git" $S; git -C $S checkout -q --detach v1.0.5
    bash $S/despliegue/instalar.sh > "$T/salida" 2>&1 || { tail -50 "$T/salida"; exit 1; }
    puerto=8080; clave_inicial="$(clave)"
    funciona v1.0.5 8080
    publicar v9.0.0
    pedir v9.0.0
    es "la actualiza su propio actualizador" "$(estado resultado)" correcta
    funciona v9.0.0 8080
fi
sql "UPDATE eventos SET titulo = 'Dato que no se pierde' WHERE id = 1" >/dev/null
contar() { sql "SELECT count(*), count(*) FILTER (WHERE titulo = 'Dato que no se pierde'), (SELECT count(*) FROM migraciones) FROM eventos"; }
datos="$(contar)"; es "hay un dato que vigilar" "$(cut -d'|' -f2 <<< "$datos")" 1

echo "== Actualización descargando"
publicar v9.1.0; pedir v9.1.0
es resultado "$(estado resultado)" correcta; funciona v9.1.0 $puerto; solo_despliegue
es "datos intactos" "$(contar)" "$datos"

echo "== Versión mala: cambia la base y no arranca"
echo "ALTER TABLE eventos RENAME TO eventos_rota;" > "$T/fuente/api/migrations/0998_cambia.sql"
echo "SELECT 1/0;" > "$T/fuente/api/migrations/0999_rota.sql"
publicar v9.2.0; pedir v9.2.0
es resultado "$(estado resultado)" revertida; es "falla al arrancar" "$(estado paso_fallido)" recrear
es "la base llegó a cambiar y se repuso" "$(grep -c 'Restaurando la base' "$(ls /var/log/bingo-web/*.log | tail -n 1)")" 1
funciona v9.1.0 $puerto; solo_despliegue
es "datos intactos" "$(contar)" "$datos"

echo "== Repetir el instalador"
bash $S/despliegue/instalar.sh > "$T/salida" 2>&1 || { cat "$T/salida"; exit 1; }
funciona v9.1.0 $puerto
es "sin clave nueva" "$(grep -c 'Clave: ' "$T/salida" || true)" 0

docker image ls; du -sh $S
echo; if (( fallos )); then echo "$fallos fallos"; al_fallar 0; exit 1; fi; echo "Todo bien"
