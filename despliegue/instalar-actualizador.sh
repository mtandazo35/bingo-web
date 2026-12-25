#!/usr/bin/env bash
# Pone en marcha las actualizaciones desde la pantalla: carpetas de intercambio y servicios de systemd. Lo llama
# instalar.sh; se puede repetir. La aplicación solo deja un pedido en una carpeta; quien actualiza es este servicio.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
aqui="$(pwd)"
buzon=/var/lib/bingo-web/actualizacion
unidades=/etc/systemd/system

[[ "$(id -u)" == 0 ]] || { echo "Las actualizaciones desde la pantalla necesitan instalarse como root." >&2; exit 1; }
[[ -d /run/systemd/system ]] || { echo "Este servidor no usa systemd: se actualiza por consola." >&2; exit 1; }
git rev-parse --git-dir >/dev/null 2>&1 || { echo "La carpeta no es un clon de git: no se puede actualizar sola." >&2; exit 1; }

# 10001 es el usuario sin privilegios de la API (api/Dockerfile).
install -d -m 755 /var/lib/bingo-web "$buzon" "$buzon/estado"
install -d -m 700 -o 10001 -g 10001 "$buzon/pedido"

servicio() { # nombre orden descripcion
    cat > "$unidades/$1.service" <<U
[Unit]
Description=$3
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$aqui
Environment=HOME=/root GIT_TERMINAL_PROMPT=0 "GIT_SSH_COMMAND=ssh -o BatchMode=yes"
ExecStart=/bin/bash "$aqui/actualizar.sh" $2
TimeoutStartSec=infinity
# Si se detiene a mitad, da tiempo a volver a la versión anterior.
TimeoutStopSec=900
KillMode=mixed
U
}
servicio bingo-web-actualizar --pedidos "Bingo web: atiende los pedidos de la pantalla"
servicio bingo-web-comprobar --comprobar "Bingo web: mira si hay una versión nueva"

cat > "$unidades/bingo-web-actualizar.path" <<U
[Unit]
Description=Bingo web: vigila los pedidos de la pantalla

[Path]
PathExists=$buzon/pedido/actualizar.json
PathExists=$buzon/pedido/comprobar.json

[Install]
WantedBy=multi-user.target
U
cat > "$unidades/bingo-web-comprobar.timer" <<U
[Unit]
Description=Bingo web: mira cada hora si hay una versión nueva

[Timer]
OnBootSec=2min
OnUnitActiveSec=1h

[Install]
WantedBy=timers.target
U
systemctl daemon-reload
systemctl enable --quiet bingo-web-actualizar.path bingo-web-comprobar.timer
systemctl restart bingo-web-actualizar.path bingo-web-comprobar.timer
systemctl start bingo-web-comprobar.service || true
echo "Actualizaciones desde la pantalla: activadas."
