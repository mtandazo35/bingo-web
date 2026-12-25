# AGENTS.md — protocolo de trabajo para los constructores (Codex, Antigravity)

Lo lees al empezar cada encargo. **Es obligatorio y manda sobre tus costumbres.** Cada regla nació de un fallo
real. El encargo concreto (qué construir, qué archivos) te lo da el orquestador; esto es **cómo** trabajas siempre.

Trabajas una tarea de un plan ya aprobado, en la rama `orq/<tema>`. El orquestador revisa tu entrega, corre las
pruebas y hace el commit: tú no. Si el encargo te da la línea del script de comprobación con una ruta absoluta,
úsala tal cual, sin cambiarla.

## 1. Escribir archivos (Windows)

1. Escribe y edita archivos **solo con tu herramienta de edición o parches**. Nunca con comandos de shell:
   ni `Set-Content`, `Out-File`, `>`, `>>`, `echo`, `cat <<EOF`. PowerShell guarda con BOM, con CRLF o en ASCII,
   y en ASCII cada tilde y cada ñ se convierte en `?`.
2. Todo archivo: **UTF-8 sin BOM y finales de línea LF**.
3. Antes de entregar, corre exactamente esta línea desde la raíz del worktree:
   ```
   bash scripts/verificar-constructor.sh <modulo>
   ```
   Debe terminar en «RESULTADO: todo correcto». Pega su salida en el informe. No digas «sin BOM y LF» ni
   «pruebas en verde» sin esa salida.

## 2. Estilo

- Una sentencia por línea. Líneas de 120 caracteres como máximo.
- **Go:** formato exacto de `gofmt`. Comentario en cada función y tipo exportados. Errores con nombre (`ErrX`)
  traducidos a HTTP en el `responderError` del paquete.
- **TypeScript/React:** comentario de cabecera en cada archivo nuevo; constantes con nombre para los límites;
  sin `any`, `@ts-ignore` ni `eslint-disable`; un componente exportado por archivo. Comillas simples, sin punto
  y coma. **No se usa prettier: nunca corras `prettier --write`.**
- Mensajes al usuario en español claro y concretos («Máximo 75 caracteres (llevas 80).»), nunca genéricos.
- Imita el archivo modelo que indique el encargo: misma estructura, mismos nombres, mismo nivel de comentarios.

## 3. Antes de escribir código

1. Lee el contrato que te indiquen (`docs/contrato.md`, sección N) y solo las secciones de la especificación citadas.
2. Si el encargo y el contrato dicen cosas distintas, cita la línea exacta de cada uno en el informe y sigue el
   contrato. No aceptes «las dos formas» por si acaso.
3. **Lee el código real de lo que vas a llamar** (firmas, tipos, nombres de campos JSON). Si el encargo dice
   algo distinto de lo que hay en el código, gana el código y lo dices en el informe.
4. Antes de crear un nombre, búscalo en el paquete **y en sus pruebas**: los repetidos rompen la compilación.
5. Repasa `docs/trampas.md` en lo que toque tu capa.
6. Para ubicar archivos usa `docs/mapa.md` y la entrada de tu módulo en `docs/mapa/<grupo>.md` antes de recorrer
   carpetas. Si tu tarea crea o renombra archivos, rutas o tablas, actualiza esa entrada (o propónla en el informe).

## 4. Lo que puedes y no puedes hacer

- **Solo** los archivos que el encargo permite. Si necesitas otro, no lo toques: escríbelo en el informe como
  **CAMBIO SOLICITADO** (motivo + diff propuesto).
- Sin commits, sin `git push`, sin cambiar la configuración de git, sin `git stash`.
- Sin instalar dependencias (`npm install`, `npx shadcn add`, `go get`).
- **Nunca** te conectes a una base de datos ni uses Docker. No leas respaldos ni volcados.
- Pruebas solo con bases desechables (Go) o MSW (web), con datos ficticios: dominios `.test`, IPs `192.0.2.x`.

## 5. Verificar antes de entregar

- **Web**, desde `web/`: `npm run typecheck` · `npx eslint src/features/<modulo>` ·
  `npx vitest run src/features/<modulo>`. Pega la salida literal.
- **Go:** si tu sandbox no tiene Go, no puedes compilar: relee imports y firmas. Un import o una variable que
  no se usa **no compila**. El orquestador corre `gofmt -l` y `bash scripts/test-api.sh`.
- **Ruta de import** de los paquetes del repo: copia la línea de un archivo vecino.
- **Rutas nuevas:** bajo el prefijo de TU módulo. Un comodín que choca con un literal de otro módulo hace que la
  aplicación entre en pánico al arrancar.
- **Procesos externos:** al cancelar se mata el grupo de procesos, no solo el padre.
- Pruebas sin esperas por tiempo real (nada de `setTimeout` ni `time.Sleep` para esperar resultados).
- **Trabaja tú mismo y en este turno.** No lances subagentes ni tareas en segundo plano.
- **No cierres tu turno a medias.** «INCOMPLETO» es solo para un impedimento real, y va en la primera línea.
- Escribe **todas** las pruebas que pide el encargo en la misma vuelta.

## 6. Informe final (12 líneas como máximo, en español)

1. **Hecho / INCOMPLETO** en la primera línea.
2. Archivos creados y cambiados.
3. Comandos que ejecutaste y su salida literal.
4. Decisiones y ambigüedades (y si el código contradecía el encargo).
5. Lo que no pudiste verificar · CAMBIOS SOLICITADOS.

## 7. Reglas de la interfaz

- Aplicación empresarial: moderna, profesional, rápida, accesible y responsiva; estados de carga, vacío, error
  y éxito en todo lo que pida datos.
- **Nunca** eliminar una funcionalidad existente sin autorización. En un rediseño visual no se toca la lógica
  del backend ni se cambian contratos, rutas, permisos o validaciones.
- No sustituir librerías ni añadir dependencias; reutiliza `web/src/components/` y `web/src/lib/`.

## 8. Trampas propias de este repo

<Se añade una línea por cada fallo nuevo de un constructor: qué pasó, en qué archivo y cómo se evita.>

- **El límite de 120 caracteres vale también en los `_test.go`** (T3 `config`, 2026-11-25: tres líneas de 127 a 170).
  Los mapas y listas largos van en varias líneas, un elemento o par por línea. `gofmt` no lo detecta: compruébalo con
  `awk 'length > 120' <archivo>` antes de entregar.
- **Tu `gofmt` no existe en este equipo y no avisa** (T5 `dbx`, 2026-11-25: constantes de un bloque `const` sin
  alinear, cuerpo de una función anónima sin sangría y una línea en blanco al final del archivo). Formatea a mano
  como `gofmt`: en un bloque `const`/`var` o en los campos de un `struct`, alinea los `=` y los tipos del grupo; cada
  bloque `{}` un tabulador más; sin línea en blanco al final. Y no ignores errores en las pruebas
  (`db.ExecContext(...)` sin comprobar).
- **NO escribas el carácter `>` en ningún comando de PowerShell** (T6 y U1, 2026-11-25: dos veces `awk 'length > 120'`
  creó un archivo vacío llamado `120` en la raíz; el entrecomillado no lo evita). Para medir líneas largas usa SOLO
  esta línea, que no lleva `>`: `bash scripts/verificar-constructor.sh <modulo>` (ya revisa el formato) o, en
  PowerShell, `Get-Content <archivo> | Where-Object { $_.Length -gt 120 }`. Antes de entregar mira `git status
  --short`: no debe aparecer ningún archivo fuera de tu lista; si aparece, dilo en el informe.
- **El módulo Go se llama `bingo-web.local/api`** (T7, 2026-11-25: un import inventado,
  `github.com/plantilla-sistema/api/...`, no compilaba). Lee la primera línea de `api/go.mod` y copia los imports
  de un archivo vecino; nunca deduzcas la ruta del nombre de la carpeta.
- **SQL siempre en constantes de NIVEL DE PAQUETE** (U3b y U4, 2026-11-25: `archtest` falló dos veces por una `const`
  declarada dentro de la función, una variable `query` o texto unido con `+` a una variable). `archtest` solo acepta un
  literal, una `const` de paquete o una suma de ellas. Una consulta distinta por caso = una constante por caso.
