# Mapa del código — bingo-web

Para qué sirve: saber **qué archivos tocar** sin leer el repo entero. Este archivo se carga solo en cada
sesión (lo importa `CLAUDE.md`); el detalle por módulo está en `docs/mapa/<grupo>.md` y se lee **solo el
grupo que toca el cambio**. Las especificaciones (`docs/modulos/*.md`, `docs/contrato.md`) se abren por
sección, nunca enteras.

**Mantenerlo vivo:** si un cambio crea, borra o renombra archivos, rutas, tablas o trabajadores, se actualiza
la entrada de su módulo en `docs/mapa/` **en el mismo commit**. Un hook `Stop` global
(`~/.claude/scripts/revisar_mapa.py`) avisa cuando un commit añadió, borró o renombró código sin tocar el mapa.

## Cómo está hecho un módulo

Forma fija en `docs/guia-modulo.md` §2. El mapa **no la repite**: solo nombra lo que se sale de ella.

- **API (Go)**: `api/internal/<modulo>/` con `service.go`, `handler.go` (`Register`), `modelo.go`,
  `validacion.go`, `errores.go`, `consultas.go` (todo el SQL como constantes), `lectura.go`/`escritura.go`,
  `auditoria.go`, `*_test.go`. Contrato HTTP en `api/openapi/<modulo>.yaml`.
- **Web (React)**: `web/src/features/<modulo>/` con `tipos.ts`, `api.ts`, `hooks.ts`, `esquemas.ts`,
  `parametrosUrl.ts`, `routes.tsx`, `index.ts`, `*Page.tsx`, `soporte-pruebas.tsx`, `*.test.tsx`.

**Montaje**
- API: UNA línea en `modulos()` de `api/internal/app/app.go`.
- Web: UNA entrada en la lista de `web/src/app/modulos.tsx`; de ahí salen la ruta protegida y el menú.
- Variable de entorno nueva: solo en `api/internal/config/config.go`.
- Migración nueva: `api/migrations/NNNN_<tabla>.sql` en el rango del módulo (`docs/contrato.md`, tabla de
  rangos). Una migración aplicada no se edita.

## Reglas que el código hace cumplir

- **SQL constante** (`api/internal/archtest`): nada de `Sprintf` ni concatenar variables en una consulta.
- **Auditoría dentro de la transacción** (`api/internal/auditoria`).
- **Permisos**: cada ruta va envuelta en `mw.Autenticado` o con el permiso del catálogo `api/internal/authz`.
- **Congelados** (`docs/guia-modulo.md` §7): paquetes compartidos, `app`, `cmd`, migraciones de otros rangos.

## Índice de módulos → grupo del detalle

| Módulo | API (`api/internal/`) | Web (`web/src/features/`) | Detalle |
|---|---|---|---|
| Fundación (login, permisos, auditoría, base, web común) | `auth`, `authz`, `auditoria`, `dbx`, `httpx`, `config`, `migrate`, `password`, `testsupport`, `archtest` | `auth` | [fundacion](mapa/fundacion.md) |
| Bingos (diseño, cartones, PDF) | `eventos`, `hojapdf` | `eventos` | [bingos](mapa/bingos.md) |
| Actualización del sistema | `actualizacion`, `version` | `sistema` | [fundacion](mapa/fundacion.md) |

Al añadir un módulo: una fila aquí y su entrada en un grupo de `docs/mapa/` (crear el grupo si no encaja en
ninguno; un grupo = módulos que se tocan juntos, 50-100 líneas).

## Formato de una entrada (copiar en el grupo)

```
### <modulo>
- Qué: una frase de lo que hace para el usuario.
- API: `api/internal/<modulo>/` — prefijos de ruta. Extra: solo los archivos FUERA del patrón (3-6 palabras c/u).
- Para cambiar… (solo si el módulo es grande): «tal cosa → archivo».
- Web: `web/src/features/<modulo>/` — páginas; archivos fuera del patrón; lo que otros módulos reutilizan.
- Tablas: propias / las que lee de otros.
- Usa / lo usan: paquetes internos que importa y quién lo importa.
- Spec/e2e: `docs/modulos/<modulo>.md` §… · pruebas de recorrido.
- Trampas: 0-2 cosas no obvias que rompen un cambio ingenuo (citar archivo).
```

## Flujos que cruzan módulos

(Se añaden aquí cuando existan: «X → Y → Z» con el archivo de cada paso.)
