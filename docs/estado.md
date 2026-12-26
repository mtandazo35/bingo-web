# Estado de bingo-web

## Estado actual (leer esto primero)

- **Última actualización:** 2026-12-26 · **Versión publicada:** v1.1.4
- **Hecho:** fundación y login (de la plantilla) + módulo Bingos: diseño de la hoja con vista previa, encabezado e
  imágenes a medida, figuras por tabla, números iguales o distintos, comprobador de repetidas, generación de hojas sin cartones repetidos, PDF, consulta de una hoja por número, duplicar y archivar.
  Usuarios: gestión, roles a medida, historial de cada cuenta y «Mi perfil» con cambio de contraseña.
  Auditoría y accesos en pantalla, con los cierres de sesión y su motivo.
  Día del bingo: cuatro formas de ganar, números, cuánto falta para un ganador, comprobación por número o QR, ganadores,
  pantalla para el público y terminar el bingo.
  Actualización desde la web: pedido, pasos en vivo, vuelta atrás e historial.
- **Probado con Docker real en GitHub:** instalación nueva, actualización y vuelta atrás (`scripts/probar-docker.sh`).
- **Desplegado:** en un servidor de pruebas (Debian 13), instalado con `install.sh`.
- **Siguiente:** comprobar en el servidor de pruebas que, ya con la v1.1.4 instalada, la siguiente versión se anuncia sola.

## Desarrollo en la VM `maat` (sin Docker ni root)

`~/.local/share/bingo-dev/`: Go, Node y PostgreSQL 18 propios. `pg.sh start|stop` (base en 127.0.0.1:55432),
`test.sh ./...` (pruebas Go), `run.sh` (API en :8081 e interfaz compilada en :4173, solo locales).

## Diario

### 2026-12-26 — La versión nueva se busca sola más a menudo (v1.1.4)

- Antes esperaba 10 minutos entre búsquedas y a que la persona tocara algo. Ahora busca al entrar en «Actualización» y cada 2 minutos
  con el sistema a la vista; tras 10 minutos sin uso, para.
- Verificado: suite web en verde y recorrido en navegador con una versión simulada (3 s al entrar; sola desde Inicio).

### 2026-12-26 — Tablas más grandes en «Iniciar jugada» (v1.1.3)

- Los dibujos de las tablas y de las formas de ganar miden el doble cuando hay ancho, y el formulario aprovecha las pantallas grandes.
- GitHub construye mientras prueba y parte de la última versión publicada: unos 4 minutos por versión.
- Verificado: suite web en verde y capturas con 2, 4 y 6 tablas en cuatro anchos. La v1.1.2 se instaló en 31 s, ya construida.

### 2026-12-26 — Aviso rojo de versión nueva (v1.1.2)

- Junto a «Actualización» sale «Nueva» en rojo cuando hay una versión lista. Mientras un administrador usa el sistema, se busca
  sola si la última consulta tiene más de 10 minutos.
- Verificado: suite web en verde, dos mutaciones detectadas y recorrido en navegador con una versión simulada.

### 2026-12-26 — «Iniciar jugada» más pareja (v1.1.1)

- Las tablas de la hoja salen en filas completas, el formulario es más ancho y «Marcar todas» va arriba.
- Verificado: suite web en verde y capturas con 2, 4 y 6 tablas en escritorio, ventana mediana y teléfono, y dentro del tablero.

### 2026-12-26 — Imágenes ya construidas (v1.1.0)

- GitHub prueba, construye y publica las imágenes de cada versión; el servidor las descarga y solo conserva `despliegue/`.
- Desde la v1.0.5 o anterior, la primera actualización todavía se construye en el servidor; las carpetas se van en la siguiente.
- Verificado en GitHub con Docker 29: instalación nueva, paso desde la v1.0.5, actualización y vuelta atrás con una migración rota.
  `install.sh` y `actualizar.sh` simulados en Ubuntu 22.04 y 24.04 y Debian 12 y 13.

### 2026-12-26 — Puerto 80 en instalaciones nuevas (v1.0.5)

- Si se entra directo, el sistema queda en el puerto 80. Con el proxy en el mismo servidor sigue en el 8080, porque el 80 es del proxy.
- Lo ya instalado conserva su puerto (`WEB_PORT` en `despliegue/.env`).
- Verificado: `scripts/probar-instalador.sh`, `instalar.sh` con un Docker simulado, y el servidor de pruebas pasado al 80 a mano.
- Sin verificar: una instalación nueva con Docker real.

### 2026-12-26 — Bingo loco corregido y aviso de ganador (v1.0.4)

- Corrección: el bingo loco lo gana quien tenga los 5 primeros números que salen; si nadie, se sigue con quina o llena.
- El aviso dice «¡BINGO GANADOR! Tabla 2», con el número en entero.
- Verificado: paquetes Go y suite web en verde; en el navegador, un bingo loco ganado a la quinta bola y otro que siguió con quina.

### 2026-12-26 — Rótulo de cada tabla opcional (v1.0.3)

- Sin rótulo, la hoja entera es una sola tabla: «Tabla N.º» una vez arriba, y en el juego sus partes son cuadros.
- Verificado: paquetes Go y suite web en verde; PDF con y sin rótulo, vista previa, tablero, pantalla del público y teléfono.

### 2026-12-26 — Proxy de confianza acotado (v1.0.2)

- Corrige: un cliente dentro de `172.16.0.0/12` podía falsear su dirección, y en «Accesos» salía la del contenedor en vez de la suya.
- Verificado: `scripts/probar-proxy.sh` con un nginx de verdad; paquetes Go en verde.
- Sin verificar: dentro de los contenedores, con Docker real.

### 2026-12-26 — Quina con el centro libre (v1.0.1)

- Corrección: el centro libre no cuenta en la quina; el dibujo de cada forma de ganar muestra el centro de la tabla.
- Verificado: paquetes Go y suite web en verde; en el navegador, una quina con LIBRE y otra con número en el centro.

### 2026-12-26 — Formas de ganar, terminar el bingo y v1.0.0

- Verificado: paquetes Go y suite web en verde; en el navegador, las cuatro formas hasta tener ganador, pantalla del público,
  terminar y continuar, y teléfono; instalador y actualizador con Docker simulado.
- Verificado con Docker real: respaldo restaurado en una base aparte, migraciones sobre datos existentes y plantillas.
- Sin verificar: el resumen con usuario y clave de una instalación nueva con Docker real.

### 2026-12-26 — Instalación en una línea

- Verificado: `scripts/probar-instalador.sh`, con git real y apt, Docker y root **simulados**.
- Verificado en un Debian 13 limpio de 2 GB: Docker, construcción, base, API, interfaz y servicios de systemd.
- Al terminar muestra la dirección, el usuario y la clave; y deja bingos de plantilla.
- Sin verificar: la llave de solo lectura contra GitHub; una actualización y una vuelta atrás con Docker real.

### 2026-12-25 — Actualización desde la web

- Verificado: paquetes Go y suite web en verde; `scripts/probar-actualizador.sh` con git real y Docker **simulado** (rechazos,
  respaldo malo, construcción fallida, versión que no arranca, migración rota, corte de luz, rotación); la pantalla,
  en el navegador, con los archivos que dejaría el servidor.
- Sin verificar: Docker y systemd de verdad.

### 2026-12-25 — Columnas movibles en las tablas

- Verificado: suite web en verde; en el navegador, con ratón y teclado, mover, ensanchar, ocultar, recordar y restablecer
  en bingos, usuarios, auditoría y accesos; capturas en escritorio, teléfono y oscuro.

### 2026-12-25 — Revisión de seguridad (N3)

- Hecha con Codex en solo lectura sobre cuentas, juego, web y despliegue, y otra vez sobre las correcciones. Gemini no pudo
  leer el código sin permisos extra.
- Corregido: hojas ganadoras visibles con solo `eventos:ver`, PDF simultáneos sin límite, imágenes en la caché del
  navegador, cierre de sesión que aparentaba éxito, sesión vieja al restaurar una cuenta, cambio de persona en otra pestaña.
- El rango `172.16.0.0/12` de confianza quedó acotado el 2026-12-26.

### 2026-12-25 — Diseño de la hoja y roles a medida

- Verificado: paquetes Go y suite web en verde; mutaciones de permisos y de unicidad; dos recorridos en el navegador como
  una persona (bingo completo; roles, cuentas, perfil y accesos), en escritorio, teléfono y oscuro.
- Pendiente (N3): la revisión adversaria por otra familia de modelos.

### 2026-12-25 — Día del bingo

- Verificado: paquetes Go y suite web en verde; una partida real con 300 hojas hasta que hubo ganador, comprobado aparte
  contra los números cantados; QR del PDF leído con un lector independiente; mutaciones detectadas; capturas en escritorio
  y teléfono.
- Pendiente (N3): la revisión adversaria por otra familia de modelos.

### 2026-12-25 — Auditoría y accesos

- Verificado: los 16 paquetes Go con pruebas y la suite web en verde; ocho mutaciones (permiso en ruta y en servicio, zona
  horaria, día final, reservas internas, límites del login, sesiones caducadas, motivo), todas detectadas; recorrido real
  por la API y capturas en escritorio y teléfono, en claro y en oscuro.
- Pendiente (N3): la revisión adversaria por otra familia de modelos.

### 2026-12-25 — Usuarios y perfil

- Verificado: los 15 paquetes Go con pruebas y las 741 pruebas web; seis mutaciones (permiso en ruta y en servicio, bloqueo
  de administradores, clave en la respuesta, cierre de sesiones, auditoría), todas detectadas; recorrido real por la API
  y capturas en escritorio, tablet y teléfono.
- Pendiente (N3): la revisión adversaria por otra familia de modelos.

### 2026-12-24 — Módulo Bingos

- Verificado: 14 paquetes Go y la suite web en verde; recorrido real con 300 hojas (1200 cartones) y capturas en
  escritorio, tablet y teléfono; PDF revisados con 1, 4 y 6 tablas.
- Trampa: un color claro hacía ilegible el título sobre el papel blanco; ahora pasa a negro.
