#!/bin/sh
# Escribe al arrancar en qué direcciones confía nginx para leer X-Real-IP. Lo corre la imagen de nginx (/docker-entrypoint.d).
#   - la puerta de enlace de esta red de Docker: por ahí entra un proxy instalado en el mismo servidor;
#   - PROXY_CONFIABLE: direcciones de un proxy en otra máquina, separadas por comas.
# Nadie más: quien entra directo llega con su propia dirección y no puede hacerse pasar por otra.
set -euf
destino="${PROXY_DESTINO:-/var/run/proxy-confiable.conf}"
puerta="$(ip -4 route show default | awk '{print $3; exit}')"
# Publicado por IPv6, Docker presenta a todos los de fuera con la puerta de enlace: entonces no se le cree a ella.
case "${WEB_BIND:-}" in *:*) puerta="" ;; esac
: > "$destino"
for ip in $puerta $(printf '%s' "${PROXY_CONFIABLE:-}" | tr ',' ' '); do
    # Solo direcciones o redes; una red /0 sería confiar en todo el mundo.
    if ! printf '%s\n' "$ip" | grep -Eq '^[0-9A-Fa-f.:]+(/[1-9][0-9]{0,2})?$'; then
        echo "PROXY_CONFIABLE: «$ip» no es una dirección." >&2
        exit 1
    fi
    echo "set_real_ip_from $ip;" >> "$destino"
done
