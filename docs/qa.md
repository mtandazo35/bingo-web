# QA de bingo-web

Control de calidad: qué se comprueba, quién lo comprueba, con qué evidencia y cuándo algo se da por aprobado.
Complementa `METODO.md` (cómo se trabaja) y `docs/guia-modulo.md` (qué pruebas escribe el constructor).

## 1. Reglas

1. **Un hallazgo sin reproducción es una hipótesis. Una corrección sin medición es una creencia.**
2. **Comprobar que funciona, no que está.** Que el código exista no prueba nada.
3. **No fiarse del informe.** Quien revisa ejecuta las pruebas; no lee que «pasan».
4. **Ante duda razonable en seguridad, datos, migraciones o vuelta atrás: no aprobado.** La duda no se resuelve desplegando.
5. **Un fallo silencioso sube de severidad.** Responder «todo bien» siendo falso es peor que un error visible.
6. **Analizar todo y corregir una vez.** Nada de ciclos arreglo-prueba-arreglo.
7. **Confirmar que la acción falla antes de culpar a un error del log.** Un error real puede no ser la causa.

## 2. Qué QA lleva cada cambio

| Nivel | Qué es | QA obligatorio | Aprueba |
|---|---|---|---|
| N1 cosmético | Textos, estilos, orden | Lint, tipos, compilación; vistazo en navegador | Orquestador |
| N2 funcional | Lógica, filtros, informes, API | + prueba que falla antes del arreglo, pruebas del módulo, recorrido en navegador | Orquestador + dueño |
| N3 sensible | Autenticación, permisos, datos, migraciones, dinero | + revisión adversaria, pruebas negativas, mutaciones, respaldo verificado, vuelta atrás escrita | Dueño, expresamente |
| N4 compartido | Equipos o sistemas de terceros | + prueba contra simulador, respaldo del sistema ajeno, vuelta atrás probada | Dueño del sistema ajeno |

Ante la duda, se sube de nivel.

## 3. Capas de comprobación

| Capa | Qué encuentra | Con qué | Cuándo |
|---|---|---|---|
| 1. Automática | Lo que ninguna lectura ve: tipos, nombres mal escritos, SQL armado con texto | `gofmt`, `go vet`, `archtest`, ESLint, `tsc` | Siempre |
| 2. Formato | BOM, CRLF, tildes perdidas | `scripts/verificar-constructor.sh <modulo>` | Cada entrega de un constructor |
| 3. Pruebas del módulo | Reglas de negocio, permisos, validación | `scripts/test-api.sh ./internal/<modulo>/` · `vitest run src/features/<modulo>` | Cada bloque |
| 4. Mutaciones | Pruebas que no prueban nada | Romper el código a propósito y ver que algo falla | Antes de aprobar un módulo |
| 5. Suite completa | Regresiones en otros módulos | `scripts/test-api.sh` · `npm run lint && typecheck && test && build` | Una vez, al final |
| 6. Navegador | Lo que el usuario ve de verdad | Recorrido real a 390 px y en escritorio | Todo lo visible |
| 7. Datos reales | Lo que los datos inventados no tienen | Humo de solo lectura sobre una copia real | Antes de un servidor |
| 8. Sistema real | Lo que el portátil no dice | Servidor de pruebas igual al de producción | Antes de producción |

## 4. Lista de QA por módulo

### Permisos y seguridad

- [ ] Cada ruta probada con cada rol y sin sesión; lo denegado no cambia nada.
- [ ] El permiso se comprueba en la ruta **y** en el servicio.
- [ ] Un rol no puede darse más permisos ni tocar recursos de otro (acceso por id ajeno).
- [ ] Ninguna respuesta, error ni log contiene claves, tokens o hashes.
- [ ] Las peticiones que modifican exigen la cabecera CSRF.
- [ ] Entrada hostil: JSON roto, campos de más, tipos erróneos, cuerpo enorme, ids raros.
- [ ] Búsqueda y orden no permiten inyección; los comodines se buscan como texto.

### Datos

- [ ] Validación campo a campo, con los límites exactos aceptados.
- [ ] Una operación que cambia varias tablas va en una sola transacción.
- [ ] Repetir una acción no la duplica ni la audita dos veces.
- [ ] Lo de un registro hijo no afecta a sus hermanos.
- [ ] Eliminar: activo, en uso, protegido, inexistente y éxito.
- [ ] La migración se puede aplicar dos veces y solo crea lo suyo.
- [ ] Soporta datos raros: vacíos, nulos, duplicados, fechas inválidas.

### Dinero (si aplica)

- [ ] Cálculo decimal exacto, sin coma flotante.
- [ ] Totales comparados al centavo contra una fuente independiente.
- [ ] Sin doble cobro ni doble emisión ante un reintento.
- [ ] Anular o eliminar no toca saldos de otros registros.

### Interfaz

- [ ] Estados de carga, vacío, error y éxito en cada pantalla.
- [ ] Funciona a 390 px y en escritorio; nada se sale ni se tapa.
- [ ] Todo se opera con teclado; el foco va al primer error.
- [ ] Lo que el rol no puede hacer no se ofrece.
- [ ] Recargar conserva filtros, orden y página.
- [ ] Un error del servidor no borra lo escrito.
- [ ] Modo claro y oscuro legibles.
- [ ] Textos en español, sin errores y sin datos reales.

### Entrega

- [ ] El diff solo toca archivos del módulo.
- [ ] Sin `.env`, volcados ni datos reales.
- [ ] La documentación de la misma aplicación quedó actualizada.
- [ ] No se eliminó ninguna funcionalidad existente.

## 5. Revisión adversaria (N3 y N4)

La hace un revisor que **no escribió** el código y que no escribe código de producto.

| Qué ataca | Cómo |
|---|---|
| Escalada de privilegios | Un rol menor intenta crear o cambiar lo de uno mayor |
| Acceso a lo ajeno | Pedir por id un recurso que no es suyo |
| Inyección | Texto malicioso en búsqueda, orden y campos |
| Filtración | Buscar secretos en respuestas, errores y log |
| Concurrencia | La misma acción muchas veces a la vez; se comprueban invariantes, no tiempos |
| Datos heredados | Filas incompletas, duplicadas o con valores que hoy no se aceptarían |
| Fallo a mitad | Cortar la operación después de confirmar y reintentar |

**Independencia:** si el mismo actor escribió el código y las pruebas, cambiar de papel no añade independencia.
La real viene de otra persona, de una herramienta que no comparte los supuestos, del sistema real o del usuario.
Cuando no se pueda conseguir, se declara en el informe en vez de aparentarla.

## 6. Severidad

Se calibra por **alcance real**: desde dónde se alcanza y a quién le duele.

| Severidad | Criterio | Ejemplo genérico |
|---|---|---|
| Crítica | Pérdida de dinero o de datos, o acceso sin permiso, alcanzable hoy | Un rol menor puede crearse un administrador |
| Alta | Función principal rota o dato incorrecto que se guarda | Un total mal calculado que se factura |
| Media | Función secundaria rota con forma de evitarla | Un filtro que no filtra |
| Baja | Cosmético o de comodidad | Un texto cortado |

Antes de decir «crítico» se comprueba desde dónde se alcanza de verdad. Un fallo silencioso sube un escalón.

## 7. Informe de QA

```
## QA — <módulo o cambio> — <AAAA-MM-DD>
Nivel:        N1 | N2 | N3 | N4
Revisó:       <quién> (independiente del autor: sí | no)
Commit:       <hash>

Ejecutado.    Comando y resultado LITERAL de cada comprobación.
Recorrido.    Qué se recorrió en navegador, a qué anchos, con qué rol.
Mutaciones.   Mutación → prueba que la detectó.

Defectos.
  N.º | Severidad | Archivo y línea | Qué pasa | Cómo reproducirlo

No verificado. Lo que no se pudo comprobar y por qué.

Veredicto:    APROBADO | CON OBSERVACIONES | REQUIERE CORRECCIONES | BLOQUEADO
```

| Veredicto | Significa | Qué sigue |
|---|---|---|
| APROBADO | Sin defectos | Se funde |
| CON OBSERVACIONES | Defectos bajos o medios que no impiden usarlo | Se funde y se anotan |
| REQUIERE CORRECCIONES | Algún defecto alto o crítico | Vuelve al constructor |
| BLOQUEADO | No se puede evaluar o falta una autorización | Se para y se avisa |

## 8. Corrección de defectos

1. Se analiza la lista **completa** antes de tocar nada.
2. Por cada defecto: una prueba de regresión que falla con el código anterior y pasa con el nuevo.
3. No se cambia nada fuera de la lista.
4. Se ejecuta una sola vez y se vuelve a revisar solo lo corregido.
5. El defecto que enseña algo nuevo va a `docs/trampas.md`.

## 9. QA antes de un servidor

- [ ] Suite completa en verde sobre el commit exacto que se despliega.
- [ ] Humo de solo lectura sobre una copia de datos reales.
- [ ] Respaldo de base y código hecho **y verificado**; si falla, se aborta.
- [ ] Vuelta atrás escrita y, en N3 y N4, probada.
- [ ] Autorización expresa del dueño para este despliegue.

## 10. QA después de desplegar

Desde N2 se define antes de aplicar:

| Qué observar | Durante cuánto | Señal que dispara la vuelta atrás |
|---|---|---|
| <…> | <…> | <…> |

Un despliegue que nadie observa lo descubre roto un usuario.

## 11. Registro

| Fecha | Módulo o cambio | Nivel | Veredicto | Defectos (críticos / altos / medios / bajos) | Commit |
|---|---|---|---|---|---|
| <…> | <…> | <…> | <…> | <…> | <…> |
