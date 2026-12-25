# Pila de bingo-web

Con qué lenguaje y con qué complementos se trabaja. **Pila fija**: no se sustituye una librería ni se añade
una dependencia sin autorización del dueño.

> Versiones verificadas el 2026-11-14 contra los registros oficiales (go.dev, proxy de módulos de Go, npm,
> postgresql.org). Al arrancar un sistema nuevo se vuelven a comprobar y se anota la fecha en la sección 8.

## 1. Resumen

| Capa | Elección | No se usa |
|---|---|---|
| Backend | **Go** con `net/http` de la biblioteca estándar | Frameworks (Gin, Fiber, Echo), ORM |
| Base de datos | **PostgreSQL** (decisión del dueño, 2026-11-14). MariaDB solo si el sistema debe compartir la base de uno heredado | SQLite en sistemas multiusuario |
| Acceso a datos | `database/sql` + driver oficial, SQL escrito a mano y constante | SQL armado con texto, `SELECT *` |
| Frontend | **React + TypeScript** estricto, **Vite** | Next.js, CDN, JavaScript sin tipos |
| Estilos | **Tailwind** (plugin de Vite) + **shadcn/ui** (sobre Radix) | Colores fijos, CSS suelto, otra librería de UI |
| Empaquetado | **Docker Compose** (api, web, base) | Instalación a mano en el host |
| Servidor | Debian estable, Caddy o nginx delante, systemd, UFW | Exponer la base, SSH con contraseña |
| Lenguajes descartados | — | PHP, Laravel |

## 2. Backend (Go)

| Pieza | Elección | Nota |
|---|---|---|
| Versión | Go 1.27 (1.27.4) | En el PC no hay Go: se compila y prueba en Docker (`golang:1.27-alpine`) |
| PostgreSQL | 18 (18.7) | Imagen `postgres:18-alpine`. La 19 está en versión candidata: no se usa |
| Dependencias | `github.com/jackc/pgx/v5` 5.12.0 · `golang.org/x/crypto` 0.58.0 | Las únicas fuera de la biblioteca estándar. Se fija la versión anterior a una publicada hace menos de dos semanas |
| HTTP | `net/http` + `http.ServeMux` con patrones (`"GET /api/x/{id}"`) | Cada módulo registra sus rutas bajo SU prefijo |
| Base | `database/sql` + `pgx` en modo estándar | Pool único; un módulo nunca abre el suyo. Parámetros `$1`, errores por SQLSTATE, bloqueos consultivos |
| Logs | `log/slog` | Sin cuerpos ni cadenas de consulta |
| Claves | bcrypt, coste 12 | El hash se calcula antes de tomar bloqueos |
| Dinero | Decimal exacto en un paquete propio (`dinero`) | Nunca `float` |
| Migraciones | Paquete propio `migrate`: archivos `.sql` numerados, suma SHA-256, bloqueo | Una migración aplicada no se edita |
| Formato y análisis | `gofmt`, `go vet` | Corren siempre en el script de pruebas |
| API | OpenAPI 3.1, un YAML por módulo | Con prueba de que describe lo implementado |

Paquetes compartidos de la fundación (nombres de referencia):

| Paquete | Qué resuelve |
|---|---|
| `config` | Variables de entorno; nadie más las lee |
| `httpx` | Error único en JSON, CSRF por cabecera, 404/405 en JSON, id de ruta, IP del cliente |
| `auth` | Sesión, `Principal`, middlewares (`Autenticado`, `ConPermiso`) |
| `authz` | Catálogo de roles y permisos `recurso:accion` |
| `password` | Hash y verificación |
| `dbx` | Transacciones con reintento, paginación, `LIKE` escapado, errores del motor |
| `auditoria` | Registro de quién cambió qué, dentro de la transacción del cambio |
| `migrate` | Aplicar migraciones al arrancar |
| `testsupport` | Base real y desechable por prueba, semillas |
| `archtest` | Prueba que impide SQL armado con texto |
| `app` | Monta todo: una línea por módulo |

## 3. Frontend (React)

| Pieza | Elección | Versión de referencia |
|---|---|---|
| Biblioteca | React | 19.3 |
| Lenguaje | TypeScript estricto | 5.9 |
| Empaquetador | Vite + `@vitejs/plugin-react` | 8.3 |
| Estilos | Tailwind con `@tailwindcss/vite` | 4.3 |
| Componentes | shadcn/ui (`radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tw-animate-css`) | — |
| Iconos | `lucide-react` | — |
| Rutas | `react-router` | 7 |
| Datos del servidor | TanStack Query | 5 |
| Tablas | TanStack Table | 8 |
| Formularios | `react-hook-form` + `@hookform/resolvers` | 7 |
| Validación | zod | 4 |
| Avisos | Sonner | 2 |
| Pruebas | Vitest + jsdom + Testing Library (`react`, `user-event`, `jest-dom`) + MSW | Vitest 5, MSW 2 |
| Lint | ESLint + `typescript-eslint` + `react-hooks` + `react-refresh` | ESLint 10 |
| Node | 22.12 o superior (24 en el PC) | — |

**Versiones mayores nuevas que NO se adoptan todavía** (existen en npm al 2026-11-14): TypeScript 7,
`react-router` 8, TanStack Table 9 y MSW 3. El código de referencia está probado con las de la tabla; subir
una mayor es un cambio aparte, con su changelog leído y su aprobación.

Reglas de la pila del front:

- **Sin prettier.** Estilo del repo: comillas simples, sin punto y coma; se formatea a mano como el código vecino.
- Sin `any`, `@ts-ignore`, `@ts-expect-error` ni `eslint-disable`.
- Tema claro y oscuro **solo con tokens** (`bg-background`, `text-muted-foreground`…); nada de `#hex` ni `bg-red-500`.
- `components/ui/*` (shadcn) no se edita a mano. Un componente nuevo lo añade el orquestador.
- En un worktree solo se permite `npm ci`. Nada de `npm install`, `npm update` ni `npx shadcn add`.

Scripts de `web/package.json`: `dev`, `build` (`tsc -b && vite build`), `typecheck`, `test`, `lint`.

## 4. Estructura del repo

```
bingo-web/
├── api/
│   ├── cmd/api/            punto de entrada
│   ├── internal/           un paquete por módulo + los compartidos
│   ├── migrations/         NNNN_<nombre>.sql
│   ├── openapi/            <modulo>.yaml
│   └── Dockerfile
├── web/
│   ├── src/app/            enrutador, layout, lista de módulos
│   ├── src/components/     piezas compartidas (y ui/ de shadcn)
│   ├── src/features/       una carpeta por módulo
│   ├── src/lib/            api, errores, formato, listas
│   ├── src/test/           soporte de pruebas, MSW, fixtures
│   └── Dockerfile
├── docker/                 compose.yml y lo que montan los contenedores
├── scripts/                test-api.sh, verificar-constructor.sh
├── e2e/                    recorridos en navegador
├── docs/                   contrato, guía, módulos, decisiones, estado
├── AGENTS.md  CLAUDE.md  README.md
└── .gitattributes  .gitignore
```

## 5. Scripts que todo repo trae

| Script | Qué hace |
|---|---|
| `scripts/test-api.sh` | Levanta una base desechable (nombre único, sin publicar puertos), corre `go vet` y `go test -count=1` en Docker. Acepta paquete, `-run` y `RACE=1` |
| `scripts/verificar-constructor.sh <modulo>` | Ya viene en la plantilla. Revisa lo que cambió: BOM, CR, tildes perdidas; si se tocó `web/`, typecheck + eslint + vitest del módulo; si se tocó `api/` y hay Docker, `gofmt` y pruebas |

## 6. Complementos del puesto de trabajo

| Herramienta | Papel |
|---|---|
| Skill `/orquestar` | **Por aquí pasa toda la construcción**: plan → aprobación → constructor por tarea → revisión → commit |
| Claude Code (VS Code) | **Orquestador**: planifica, arma encargos, revisa, prueba y hace los commits. No escribe el código de las tareas |
| Codex CLI + plugin `codex` | **Constructor**: lógica, API, pruebas |
| Antigravity CLI (`agy`) | Especialista de diseño: especificación UX/UI con Flash |
| Hook `guardia_modelos.py` | Bloquea modelos y esfuerzos prohibidos antes de lanzar |
| AI Control Center (extensión VS Code) | Ver la cuota antes de lanzar constructores |
| Docker Desktop | Compilar Go, base de pruebas, contenedores locales |
| Git + GitHub privado | Solo se sube `main`; ramas de trabajo `orq/<tema>` quedan locales |
| Edge por CDP | Recorrido real de lo visible (390 px y escritorio) |

## 7. Entorno Windows: lo que hay que saber

- Finales de línea **LF** y **UTF-8 sin BOM** en todo. `.gitattributes`: `* text=auto eol=lf`.
- En Git Bash: `docker run` necesita `MSYS_NO_PATHCONV=1` y rutas con `pwd -W`.
- Los heredocs con barras invertidas se corrompen: los archivos se crean con el editor, no con `cat <<EOF`.
- `sleep` suelto está bloqueado: esperar con un bucle que compruebe una condición real.
- `gofmt` no está en el PC: se corre dentro del contenedor.

## 8. Verificación de versiones

| Fecha | Quién | Qué se comprobó | Cambios |
|---|---|---|---|
| 2026-11-14 | Orquestador | Go 1.27.4 · PostgreSQL 18.7 · pgx 5.13.0 · x/crypto 0.59.0 · React 19.3.1 · Vite 8.3.8 · Tailwind 4.3.5 · TanStack Query 5.107 · zod 4.6.7 · Vitest 5.1.0 · ESLint 10.15 | Se fijan pgx 5.12.0 y x/crypto 0.58.0 (las últimas tienen 3 días). No se adoptan TypeScript 7, react-router 8, TanStack Table 9 ni MSW 3 |
| <AAAA-MM-DD> | <…> | <…> | <…> |
