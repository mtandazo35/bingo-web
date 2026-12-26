# Despliegue de bingo-web

Cómo se lleva el sistema a un servidor. **Ningún despliegue se hace sin una orden expresa del dueño para ese
despliegue**; una autorización anterior no vale para el siguiente.

Lo que se haga en un servidor se anota en su nota de memoria (`project_<servicio>_<ip>.md`), no en este repo.

## 1. Entornos

| Entorno | Dónde | Datos | Quién autoriza |
|---|---|---|---|
| Local | PC, Docker Compose | Inventados o copia local | — |
| Pruebas | VPS Debian igual a la de producción | Copia real si el dueño lo decide; se borra al terminar | Dueño |
| Producción | <servidor> | Reales | Dueño, cada vez |

## 2. Servidor: requisitos

- Debian estable, hora del host en `America/Guayaquil`; contenedores y API en UTC.
- Docker y Docker Compose.
- SSH solo con clave pública.
- Proxy con HTTPS delante (Caddy o nginx). La API escucha en `127.0.0.1`.
- La base **no publica puerto**.
- UFW: primero las reglas del servicio, después `enable`, en un solo paso.
- Recursos medidos antes de paralelizar nada: más procesos es más memoria.

| Dato | Valor |
|---|---|
| Servidor | <nombre genérico; la IP va en la nota de memoria> |
| Ruta de instalación | `/root/bingo-web/` |
| Dominio | <…> |
| Puertos abiertos | <…> y a quién |

## 3. Qué se entrega para desplegar

| Pieza | Dónde |
|---|---|
| Instalación en una línea | `install.sh` (`README.md`): Docker si falta, código en `/root/bingo-web` y llama al instalador |
| Compose de servidor | `despliegue/compose.yml` |
| Instalador | `despliegue/instalar.sh` (se copia y corre en `/root`, nunca en `/tmp`) |
| Variables | `despliegue/.env.example` (el `.env` real no va a git) |
| Secretos | `despliegue/secrets/` en el servidor, fuera de git |
| Respaldo | `despliegue/respaldar.sh` |
| Actualización | `despliegue/actualizar.sh vX.Y.Z` (el mismo que usa la pantalla; vuelve solo a la anterior si falla) |

Reglas de los scripts:

- Finales LF (`.gitattributes`).
- Detectan el hardware y el entorno al correr; no dan por hecho el del servidor de pruebas.
- No llaman `HOSTNAME`, `UID`, `PWD` ni `RANDOM` a una variable propia.
- Tras escribir configuración: `systemctl enable` **y** `restart` (`enable --now` no reinicia lo que ya corre).
- Para detener algo: `systemctl stop`, nunca `pkill -f`.

## 4. Antes de desplegar

- [ ] Orden expresa del dueño para este despliegue.
- [ ] Suite completa en verde sobre el commit exacto que se despliega: `<hash>`.
- [ ] QA del nivel correspondiente aprobado (`docs/qa.md`, sección 9).
- [ ] Changelog de las dependencias que cambian de versión leído, con su impacto anotado.
- [ ] Respaldo hecho **y verificado** (sección 5).
- [ ] Vuelta atrás escrita (sección 7) y, en N3 y N4, probada.
- [ ] Definido qué se observa después y qué dispara la vuelta atrás (sección 8).

## 5. Respaldo

Todo despliegue empieza por aquí y **aborta si falla**.

| Qué | Cómo | Dónde queda |
|---|---|---|
| Base de datos | Volcado completo | `/root/backups/bingo-web-bd-<AAAAMMDD-HHMM>.sql.gz` |
| Código y configuración | `tar.gz` de `/root/bingo-web/` | `/root/backups/bingo-web-<AAAAMMDD-HHMM>.tar.gz` |
| Configuración del sistema que se toque | `tar.gz` de esos archivos | `/root/backups/` |

Verificado quiere decir: el archivo existe, pesa lo razonable, se puede listar y, para la base, se restauró
en una base desechable.

## 6. Pasos

1. Respaldo (sección 5).
2. Traer el commit exacto.
3. Descargar las imágenes de la versión (las construye GitHub).
4. Aplicar migraciones (las aplica la API al arrancar; una migración aplicada no se edita).
5. Levantar con recreación forzada del servicio que cambió: `up -d --force-recreate --no-deps <servicio>`.
6. Comprobar que el contenedor corre la imagen nueva (`docker inspect` contra `docker image inspect`).
7. Comprobaciones de la sección 8.

## 7. Vuelta atrás

| Situación | Qué se hace |
|---|---|
| Falla el arranque | Volver a la imagen anterior; la base no se tocó |
| Falla una migración | Restaurar el volcado; volver a la imagen anterior |
| Falla en uso, sin cambio de datos | Volver a la imagen anterior |
| Falla en uso, con datos nuevos | <decidir con el dueño: conservar datos o restaurar> |

Comando de vuelta atrás: `<…>` · Tiempo estimado: `<…>` · Probada el: `<AAAA-MM-DD>`

## 8. Después de desplegar

| Qué observar | Cómo | Durante cuánto | Señal de vuelta atrás |
|---|---|---|---|
| El servicio responde | `curl` a `/healthz` desde fuera | Inmediato | No responde |
| Login y una pantalla de cada módulo | Recorrido en navegador | Inmediato | Error en cualquiera |
| Errores en el log | Log de la API | <…> | Errores 500 repetidos |
| Disco y memoria | `df -h`, `free -m` | <…> | Disco por encima de <…> % |

La red de un contenedor se prueba con `curl`, no con `ping` ni `ip`.

## 9. Registro de despliegues

| Fecha y hora (Ecuador) | Entorno | Commit | Autorizó | Respaldo | Resultado |
|---|---|---|---|---|---|
| <…> | <…> | <…> | <…> | <…> | <…> |
