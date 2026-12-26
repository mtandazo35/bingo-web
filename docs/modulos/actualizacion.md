# Módulo: Actualización del sistema

Especificación **fija**: así se hace siempre la actualización de bingo-web desde la propia aplicación.
Todo sistema lo lleva. Lo marcado **Ajustable** se confirma con el dueño.

| | |
|---|---|
| Nombre en código | `actualizacion` |
| Ruta base del front | `/sistema/actualizacion` |
| Rango de migraciones | `0800`–`0899` |
| Nivel de riesgo | Alto (N3): cambia el código que corre en producción |
| Depende de | Usuarios, auditoría, `docs/despliegue.md` |

## 1. Reglas fijas

1. **Solo el Administrador** ve y lanza una actualización (`sistema:actualizar`).
2. **Toda actualización empieza con un respaldo verificado** de base y código. Si el respaldo falla, **se aborta**.
3. **La aplicación web nunca ejecuta nada con privilegios.** No corre como root ni llama a `sudo`: solo deja un
   pedido; lo ejecuta un servicio del sistema.
4. **Se instala una versión exacta** (etiqueta o commit), nunca «lo último que haya».
5. **No se retrocede por este camino**: un pedido de una versión anterior a la instalada se rechaza.
6. **Una a la vez**: con una actualización en curso, otro pedido se rechaza.
7. **Si la versión nueva no arranca sana, se vuelve sola a la anterior.**
8. **Todo queda registrado**: quién la pidió, de qué versión a cuál, cuándo y cómo terminó.
9. **Solo se ofrecen versiones publicadas** en la rama o etiquetas acordadas, con sus pruebas en verde.
10. **Mismo procedimiento a mano o por botón**: el botón y el comando corren el mismo script.

## 2. Cómo funciona

```
Administrador ──botón──▶ API ──escribe──▶ pedido (archivo, sin privilegios)
                                              │
                          servicio del sistema (root, systemd) lo detecta
                                              │
        comprobar ─▶ respaldar ─▶ traer versión ─▶ descargar ─▶ recrear ─▶ comprobar salud
                        │ falla                                              │ falla
                        ▼                                                    ▼
                     ABORTA                                          VUELVE A LA ANTERIOR
                                              │
                               estado y registro ──▶ API ──▶ pantalla
```

| Pieza | Dónde | Corre como |
|---|---|---|
| Pantalla y rutas | Aplicación | Usuario sin privilegios |
| Pedido | `/var/lib/bingo-web/actualizacion/pedido/` (`actualizar.json`, `comprobar.json`) | Lo escribe la API |
| Unidades | `bingo-web-actualizar.path` + `.service` (pedidos) y `bingo-web-comprobar.timer` + `.service` (cada hora); las pone `despliegue/instalar-actualizador.sh` | root |
| Script | `/root/bingo-web/despliegue/actualizar.sh` | root |
| Estado | `/var/lib/bingo-web/actualizacion/estado/` (`estado.json`, `disponible.json`) | Lo escribe el script; la API lo lee (montado de solo lectura) |
| Registro | `/var/log/bingo-web/actualizar-<fecha>.log` | Los 5 últimos |
| Respaldos | `/root/backups/bingo-web-pre-actualizar-<fecha>.*` | Los 5 últimos |

Quien consulta el repositorio es el servidor, no la API: la credencial de git nunca entra en la aplicación web.

El pedido lleva solo un código y la versión; quién la pidió queda en la tabla `actualizaciones`. El script **no confía** en él: valida el formato,
que la versión exista en el remoto acordado y que no sea anterior a la instalada.

## 3. Pasos del script

| N.º | Paso | Si falla |
|---|---|---|
| 1 | Tomar el bloqueo (una a la vez) | Rechaza |
| 2 | Validar el pedido y la versión | Rechaza; nada cambió |
| 3 | Comprobar espacio en disco para respaldo e imágenes | Aborta; nada cambió |
| 4 | **Respaldo**: volcado de la base + `tar.gz` de código y configuración | Aborta; nada cambió |
| 5 | **Verificar el respaldo**: existe, se puede listar y se restaura en una base de prueba | Aborta; nada cambió |
| 6 | Anotar la versión actual como punto de vuelta | Aborta |
| 7 | Traer la versión exacta; de las carpetas solo queda `despliegue/` | Aborta; nada cambió |
| 8 | Descargar las imágenes y comprobar que son del commit de la etiqueta (paso `construir`: conserva el nombre) | Aborta; sigue corriendo la anterior |
| 9 | Detener interfaz y API, **segundo volcado** (el del corte: nadie puede escribir) y recrear: primero la API; la interfaz no se abre hasta que la API nueva funciona | Vuelve a la anterior |
| 10 | Migraciones (las aplica la API al arrancar) | Restaura el volcado del corte y vuelve a la anterior |
| 11 | Comprobar que el contenedor corre la imagen nueva | Vuelve a la anterior |
| 12 | Comprobar salud: `/healthz` y versión que responde | Vuelve a la anterior |
| 13 | Rotar respaldos y registros (quedan 5) | Avisa; la actualización vale |
| 14 | Escribir el estado final | — |

Hasta dónde se llegó queda anotado en `/var/lib/bingo-web/actualizacion/punto`: tras un corte de luz, el servicio termina la
actualización si la versión nueva funciona o vuelve a la anterior si no.

Reglas del script: `set -euo pipefail` con cuidado de que una orden que «no encuentra nada» no lo mate; nada de
`pkill -f`; `systemctl restart` cuando haya que reiniciar; sin variables llamadas `HOSTNAME`, `UID` o `PWD`.

## 4. Permisos

| Permiso | Roles | Qué permite |
|---|---|---|
| `sistema:actualizar` | Solo Administrador | Ver versión, comprobar, lanzar y ver el historial |

## 5. Rutas

| Método y ruta | Qué hace | Respuesta |
|---|---|---|
| `GET /api/sistema/version` | Versión instalada, commit y fecha | 200 (cualquier sesión) |
| `GET /api/sistema/actualizacion` | Versión instalada, versión disponible y estado de la última o de la que está en curso | 200 |
| `POST /api/sistema/actualizacion/comprobar` | Pide al servidor que consulte el remoto; `comprobado_en` cambia cuando contesta | 202 |
| `POST /api/sistema/actualizacion` | Deja el pedido: `{ "version" }` | 202 |
| `GET /api/sistema/actualizacion/historial` | Actualizaciones anteriores, paginado | 200 |

Errores propios:

| Código | Estado | Cuándo |
|---|---|---|
| `actualizacion_en_curso` | 409 | Ya hay una corriendo |
| `version_no_disponible` | 422 | La versión no existe o no está publicada |
| `version_anterior` | 409 | Es anterior a la instalada |
| `sin_novedades` | 409 | Ya está en esa versión |
| `actualizador_no_disponible` | 503 | El servicio del sistema no está instalado o no responde |

Detalles fijos:

- El servidor consulta la versión disponible **cada hora**; «Comprobar» lo pide a mano. Además se pide solo al entrar en
  «Actualización» y, con el sistema a la vista del Administrador, cuando la última consulta pasa de 2 minutos. Tras 10 minutos sin
  tocar nada deja de preguntar, para no alargar la sesión de quien se fue.
- Lanzar pide un aviso y un clic, sin escribir la versión (decisión del dueño para las confirmaciones).
- Un pedido que el servidor no recoge en 3 minutos se retira y queda como `abortada`.
- La respuesta es 202: la actualización sigue aunque la persona cierre la pantalla.
- El estado se consulta por sondeo; durante el reinicio la API no responde y la pantalla lo espera sin dar error.
- Ninguna ruta devuelve el contenido del registro del script con secretos: se muestran pasos y resultado.

## 6. Datos

Tabla `actualizaciones`:

| Campo | Nota |
|---|---|
| `id` | — |
| `version_desde`, `version_hasta` | Etiqueta y commit |
| `pedido_por` | Usuario; vacío si fue por comando |
| `origen` | `panel` o `comando` |
| `inicio`, `fin` | UTC |
| `resultado` | `correcta`, `abortada`, `revertida`, `fallida` |
| `paso_fallido`, `mensaje` | Sin secretos |
| `respaldo` | Nombre del archivo de respaldo |

## 7. Pantalla

| Zona | Qué muestra |
|---|---|
| Versión | La instalada, su fecha y la disponible; «Estás al día» o «Hay una versión nueva» |
| Novedades | Notas de la versión disponible |
| Acción | «Comprobar» y «Actualizar»; avisa que habrá un corte breve y que se hace respaldo antes |
| En curso | Los pasos con su estado, en vivo |
| Resultado | Correcta, abortada o revertida, con el motivo y dónde quedó el respaldo |
| Historial | Fecha, de qué versión a cuál, quién y resultado |

- En el menú, una insignia roja avisa al Administrador de que hay versión nueva; los demás roles no la ven.
- «Actualizar» abre un aviso: habrá un corte breve, no durante una jugada.
- La versión instalada se muestra también en el pie de la aplicación.

## 8. Auditoría y registros

| Acción | Cuándo |
|---|---|
| `actualizacion_pedida` | Al dejar el pedido (en la transacción de la API) |
| `actualizacion_terminada` | Al leer el resultado final, con su `resultado` |

Además, la fila de `actualizaciones` y el archivo del script (`docs/registros.md`).

## 9. Pruebas propias del módulo

1. Un rol que no es Administrador recibe 403 en todas las rutas y no ve la insignia.
2. Con una actualización en curso, un segundo pedido da 409 y no deja otro pedido.
3. Una versión anterior a la instalada se rechaza, en la API **y** en el script.
4. Un pedido con una versión manipulada (rutas, espacios, órdenes) se rechaza en el script.
5. Si el respaldo falla, el script aborta y la versión que corre no cambia.
6. Si la versión nueva no pasa la comprobación de salud, vuelve a la anterior y el estado dice `revertida`.
7. Si falla una migración, se restaura el volcado y la base queda como estaba.
8. Tras seis actualizaciones quedan cinco respaldos y cinco registros.
9. La API no ejecuta ningún proceso: una prueba de arquitectura impide `exec` en este paquete.
10. El estado y los mensajes no contienen secretos.

Las pruebas 5 a 8 las corre `scripts/probar-actualizador.sh` con un Docker simulado. Con Docker, systemd y base de verdad,
`scripts/probar-docker.sh` prueba en GitHub la instalación, la actualización y la vuelta atrás con una migración rota.

## 10. Ajustable

| Tema | Por defecto |
|---|---|
| De dónde salen las versiones | Etiquetas `v*` de la rama `main` del remoto del sistema |
| Quién publica una versión | El dueño, tras QA aprobado |
| Instantánea de la máquina virtual antes de actualizar | Sí, si hay acceso; no sustituye al respaldo |
| Aviso de versión nueva | Insignia en el menú |
| Ventana horaria permitida | Sin restricción |

## 11. Fuera de alcance

- Actualización automática sin que nadie la pida.
- Volver a una versión anterior desde la pantalla (se hace por `docs/despliegue.md`, con orden del dueño).
- Actualizar el sistema operativo o Docker.

## 12. Publicar una versión

Con el QA aprobado y todo en `main`:

```
git tag -a v1.0.0 -m "Resumen de la versión" -m "Novedades que verá el Administrador"
git push origin v1.0.0
```

Antes de etiquetar, el commit debe tener en verde el flujo «Imágenes»: los servidores hasta la v1.0.5 construyen la etiqueta sin esperar.
La etiqueta pone en marcha `.github/workflows/imagenes.yml`: construye las imágenes mientras prueba con Docker de verdad
(también el paso desde la última versión publicada) y, si todo sale bien, sube esas mismas imágenes:
`ghcr.io/mtandazo35/bingo-web-api` y `-web` con esa versión. Hasta entonces los servidores siguen ofreciendo la anterior. Si la prueba
falla, no se publica nada: se corrige y se saca otra versión.

Las notas salen en la pantalla. Una etiqueta publicada no se mueve ni se reutiliza, y una imagen publicada no se reemplaza.

Los paquetes de imágenes deben ser públicos: el servidor los descarga sin cuenta. El servidor necesita ser un clon con acceso de lectura al repositorio (llave de despliegue de solo lectura para root).

## 13. Preguntas para el dueño

| N.º | Pregunta | Recomendación | Respuesta |
|---|---|---|---|
| 1 | ¿El servidor llega al remoto de git? ¿Con qué credencial de solo lectura? | Llave de despliegue de solo lectura | <…> |
| 2 | ¿Quién publica las versiones? | El dueño | <…> |
| 3 | ¿Hay horario en que no se debe actualizar? | — | <…> |
