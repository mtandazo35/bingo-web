# Encargo a un constructor

Plantilla del encargo que arma el orquestador para **una** tarea del plan (`docs/plan.md`). Mismo formato para
Codex y para Antigravity. Se escribe en el scratchpad, no en el repo.

Los datos van **pegados**, no «lee la sección X»: el constructor gasta el turno leyendo y corta con el trabajo a medias.

---

```
Repo: <ruta absoluta>  Rama: orq/<tema>
Tarea T<n>: <título>

Primero lee AGENTS.md de la raíz. Después, este encargo.

Objetivo: <dos líneas>

Solo puedes modificar:
  <rutas exactas>
Solo leer:
  <rutas exactas>
Prohibido: commits, git push, SSH, tocar servidores, instalar paquetes, tocar archivos fuera de la
           lista, añadir nombres o IPs reales (usa dominios .test e IPs 192.0.2.x).

Contrato (pegado):
  <rutas, JSON exacto de entrada y de salida, códigos de error y cuándo sale cada uno>

Firmas reales de lo que vas a llamar (pegadas, con su archivo):
  <funciones, tipos, constantes>

Patrón a imitar: <archivo:líneas> — <qué copiar de ahí>
  <las 20 a 60 líneas clave, pegadas>

Decisiones ya tomadas:
  - <decisión del dueño que aplica>
  - Notificaciones como modal. Sin paneles no pedidos. Datos de ejemplo inventados.

Seguridad y registros que aplican a esta tarea (pegado de docs/seguridad.md y docs/registros.md):
  - <permiso de cada ruta; qué se audita y con qué acción; qué no puede salir en respuestas ni en el log>

Trampas conocidas — no repetir:
  - <de docs/trampas.md, de AGENTS.md y de la memoria, las de esta capa>

Pruebas que debes escribir (el informe marca cada número):
  1. <entrada> → <resultado esperado>
  2. <entrada> → <resultado esperado>

Puedes ejecutar: bash <ruta absoluta del árbol>/scripts/verificar-constructor.sh <modulo>
Lo compila y prueba el orquestador: <Go, Docker, suite completa>

Aceptación: <comando o criterio observable>

Al terminar: informe de AGENTS.md sección 6, con la salida literal de los comandos.
```

---

## Lista del orquestador antes de lanzar

- [ ] La tarea está en un plan aprobado.
- [ ] Trampas de la capa buscadas en la memoria, `docs/trampas.md` y `docs/estado.md`, y pegadas.
- [ ] Archivo y líneas exactos del patrón, con el fragmento pegado.
- [ ] Contrato y firmas pegados y comprobados contra el código real.
- [ ] Bloque chico: cabe en una vuelta.
- [ ] Modelo y esfuerzo lo más bajos que sirvan; cuota revisada.
- [ ] cwd en este repo; `npm ci` hecho en el árbol del constructor.
- [ ] En Codex: `--fresh` en la primera tarea o si `AGENTS.md` cambió; al reanudar se repiten modelo y esfuerzo.
- [ ] En Antigravity: sin saltarse permisos; el `-p` corto y las instrucciones dentro del encargo; se permite
      solo la línea exacta del script de comprobación, con ruta absoluta y barras `/`.

## Lista del orquestador al recibir

- [ ] `git status` y `git diff --name-only`: solo archivos permitidos; lo demás, revertido.
- [ ] `bash scripts/verificar-constructor.sh <modulo>` corrido por mí.
- [ ] Diff leído entero: cumple lo pedido, sin datos reales ni secretos.
- [ ] Aceptación de la tarea corrida por mí, no leída en el informe.
- [ ] Cada prueba numerada existe y prueba lo que dice.
- [ ] Pasa → commit sin co-autor. Falla → corrección concreta (máximo 2 rondas).
- [ ] Modelo, esfuerzo, rondas y causa anotados en `docs/estado.md`.
- [ ] Fallo nuevo del constructor añadido a `AGENTS.md` y `docs/trampas.md`.
