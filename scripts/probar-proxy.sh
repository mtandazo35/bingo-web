#!/usr/bin/env bash
# Prueba con un nginx de verdad de quién se fía web/nginx.conf para saber la dirección del cliente. Sin Docker ni root.
#   bash scripts/probar-proxy.sh        (NGINX=/ruta/nginx si no está en el PATH; necesita python3 y curl)
set -Eeuo pipefail
raiz="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
nginx="${NGINX:-nginx}"
T="$(mktemp -d)"
trap 'kill $(jobs -p) 2>/dev/null || true; rm -rf "$T"' EXIT
fallos=0
es() { if [[ "$2" == "$3" ]]; then echo "  ✓ $1"; else echo "  ✗ $1: «$2» en vez de «$3»"; fallos=$((fallos + 1)); fi; }

# En la prueba cada 127.0.0.x es un equipo distinto; 127.0.0.2 hace de puerta de enlace.
mkdir "$T/bin"; printf '#!/bin/sh\necho "default via 127.0.0.2 dev eth0"\n' > "$T/bin/ip"; chmod +x "$T/bin/ip"
export PATH="$T/bin:$PATH" PROXY_DESTINO="$T/proxy.conf"
puertos=($(python3 -c 'import socket
s=[socket.socket() for _ in "ab"]
for x in s: x.bind(("127.0.0.1",0))
print(*[x.getsockname()[1] for x in s])'))
python3 - "${puertos[0]}" <<'P' &
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
class A(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write((self.headers.get("X-Forwarded-For") or "").encode())
    def log_message(self, *a): pass
HTTPServer(("127.0.0.1", int(sys.argv[1])), A).serve_forever()
P
sed -e "s/listen 80;/listen ${puertos[1]};/" -e "s#http://api:8080#http://127.0.0.1:${puertos[0]}#" \
    -e "s#/var/run/proxy-confiable.conf#$PROXY_DESTINO#" "$raiz/web/nginx.conf" > "$T/sitio.conf"
cat > "$T/nginx.conf" <<N
daemon off; pid $T/pid; error_log $T/error.log;
events {}
http { access_log off; client_body_temp_path $T/a; proxy_temp_path $T/b; fastcgi_temp_path $T/c; uwsgi_temp_path $T/d; scgi_temp_path $T/e;
include $T/sitio.conf; }
N
arrancar() { # PROXY_CONFIABLE
    if [[ -s "$T/pid" ]]; then kill "$(cat "$T/pid")"; while [[ -e "$T/pid" ]]; do sleep 0.1; done; fi
    PROXY_CONFIABLE="$1" sh "$raiz/web/proxy-confiable.sh"
    "$nginx" -c "$T/nginx.conf" -p "$T" 2>>"$T/error.log" &
    for _ in $(seq 50); do if desde 127.0.0.1 >/dev/null 2>&1; then return; fi; sleep 0.1; done
    cat "$T/error.log"; exit 1
}
desde() { curl -fsS --interface "$1" ${2:+-H "X-Real-IP: $2"} -H 'X-Forwarded-For: 198.51.100.66' "http://127.0.0.1:${puertos[1]}/api/x"; }

echo "Sin proxy en otra máquina"
arrancar ""
es "quien entra directo llega con su dirección" "$(desde 127.0.0.21)" 127.0.0.21
es "y no puede hacerse pasar por otro" "$(desde 127.0.0.21 203.0.113.9)" 127.0.0.21
es "al proxy del mismo servidor se le cree" "$(desde 127.0.0.2 203.0.113.9)" 203.0.113.9
echo "Con un proxy en otra máquina"
arrancar "127.0.0.30, 192.0.2.0/24"
es "se le cree" "$(desde 127.0.0.30 203.0.113.9)" 203.0.113.9
es "a su vecino no" "$(desde 127.0.0.31 203.0.113.9)" 127.0.0.31
echo "Publicado por IPv6"
export WEB_BIND="[::]"; arrancar ""; unset WEB_BIND
es "a la puerta de enlace no se le cree" "$(desde 127.0.0.2 203.0.113.9)" 127.0.0.2
echo "Valores malos"
for malo in proxy.ejemplo.com 0.0.0.0/0 '192.0.2.1;' '*'; do
    if PROXY_CONFIABLE="$malo" sh "$raiz/web/proxy-confiable.sh" 2>/dev/null; then r=pasa; else r=rechazado; fi
    es "$malo" "$r" rechazado
done
if [[ "$fallos" == 0 ]]; then echo "Todo bien"; else echo "Fallos: $fallos"; exit 1; fi
