# Mapa — fundación

Lo que trae la plantilla antes del primer módulo. Índice general y formato: [../mapa.md](../mapa.md).

### auth (login y sesión)
- Qué: login, logout, `/me`, sesión por cookie, límites anti fuerza bruta, administrador inicial.
- API: `api/internal/auth/` — `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`.
  Archivos: `login.go`, `service.go`, `handler.go`, `middleware.go` (`Middlewares`: lo que cada módulo usa para
  proteger sus rutas), `ports.go`, `principal.go`, `sesion.go` (token + hash guardado), `cookie.go`,
  `limites.go`, `intentos.go`, `ip.go` (IPv6 por /64), `carga.go` (carga controlada de bcrypt), `costes.go`
  (tiempo uniforme), `purga.go`, `admin.go` (`CrearAdministradorInicial`).
- Web: `web/src/features/auth/` — `LoginPage.tsx`, `RequireAuth.tsx`, `AuthProvider.tsx`, `contract.ts`,
  `FormularioLogin.tsx`, `CuentaAtrasBloqueo.tsx`, `rutaSegura.ts` (evita redirección abierta), `espera.ts`.
- Tablas: migraciones `0100_usuarios.sql`, `0101_sesiones_accesos.sql`, `0102_accesos_cierres.sql`.
- Spec: `docs/modulos/usuarios.md` (apartado fijo), `docs/seguridad.md`.

### authz (catálogo de roles y permisos)
- `api/internal/authz/authz.go`: los permisos son código; uno nuevo se añade aquí y en `web/src/features/auth/permisos.ts`.
  Los roles son datos: `api/internal/usuarios/roles.go`, migración `0201`, pantallas `RolesPage` y `RolFormulario`.

### auditoria
- `api/internal/auditoria/`: `auditoria.go` (registra cambios de todos los módulos, con `objetivo_tipo`),
  `historial.go` (`GET /api/<recurso>/{id}/historial` paginado). Migraciones `0002_auditoria.sql`, `0003_auditoria_fecha.sql`.
  Spec: `docs/registros.md` (apartado fijo).

### Base de la API
- `dbx/` — `dbx.go`, `tx.go` (reintento por interbloqueo), `unicidad.go` (bloqueo consultivo de transacción),
  `limitador.go`, `listados.go` (paginación `page`/`page_size`, `docs/contrato.md` §2).
- `httpx/` — `respuestas.go` (JSON y formato de error único), `middleware.go`.
- `config/config.go` — toda la configuración del servidor, leída del entorno.
- `migrate/migrate.go` + `api/migrations/embed.go` — aplica `api/migrations/*.sql` en orden.
- `password/password.go` — bcrypt y validación de claves nuevas.
- `testsupport/` — `db.go` (PostgreSQL desechable por prueba, ya migrada), `semillas.go`.
- `archtest/archtest.go` — SQL siempre constante (`docs/contrato.md` §6).
- `app/app.go` — único sitio donde se conecta un módulo (`modulos()`).
- `api/cmd/api/` — `main.go` (servidor), `admin.go` (subcomando del administrador inicial).

### Base de la web (`web/src/`)
- `app/` — `modulos.tsx` (lista de módulos: ruta, permiso, sección, rutas hijas), `router.tsx`, `menu.ts`,
  `AppLayout.tsx`, `InicioPage.tsx`, `MenuDePersona.tsx`.
- `lib/` — `api.ts` (cliente HTTP único), `errores.ts`, `listas.ts`, `formato.ts`, `tabla.ts`, `uso.ts`,
  `columnas.ts` (orden, ocultas y anchos de una tabla, en `localStorage`),
  `tema.ts`, `queryClient.ts`.
- `components/` — `TablaDeDatos` (tabla con columnas movibles: bingos, usuarios, auditoría y accesos), `ListaResponsive`, `BuscadorLista`, `PaginacionLista`, `EncabezadoDeFicha`, `ErrorDeCarga`,
  `RequirePermission`, `ConfirmarAccionDialog`, `ModalDeAlta`, `CamposFormulario`; shadcn en `components/ui/`.
- `test/` — `render.tsx`, `server.ts` (MSW), `fixtures.ts`, `soporte.tsx`, `setup.ts`.

### Scripts y despliegue
- Hecho: dirección real del visitante → `web/proxy-confiable.sh`, `web/nginx.conf`, `red-propia` en `config/config.go`; prueba `scripts/probar-proxy.sh` · 2026-12-26
- `install.sh` (instalación en una línea; lo prueba `scripts/probar-instalador.sh`), `scripts/test-api.sh` (pruebas Go), `.github/workflows/imagenes.yml` + `scripts/construir-imagenes.sh` (publican las imágenes), `scripts/probar-docker.sh` (todo con Docker real, solo en máquina desechable), `scripts/verificar-constructor.sh <modulo>`, `docker/compose.yml`,
  `docs/despliegue.md`.

### usuarios (en pantalla, «Usuarios» y «Mi perfil»)
- Qué: alta, edición, rol, desactivar y restaurar, clave fijada por el administrador, historial, roles y perfil propio.
- API: `api/internal/usuarios/` — `/api/usuarios`, `/api/roles`, `/api/perfil`. Se conecta en `api/cmd/api/main.go` (no
  en `app.modulos`) porque cierra sesiones con el mismo `auth.Service` del login.
- Web: `web/src/features/usuarios/` — `UsuariosPage`, `UsuarioPage` (ficha; edición en modal), `UsuarioFormulario`,
  `AccionesDeUsuario`, `FijarClaveDialog`, `Historial`, `RolesPage`, `PerfilPage` (ruta `/perfil`, en `app/router.tsx`).
- Tablas: `usuarios`, `sesiones` y `auditoria`; sin migraciones propias.
- Para cambiar… los textos del historial → `web/src/features/registros/textos.ts`; los de los permisos → `RolesPage.tsx`; los límites →
  `service.go` (constantes) y `validacion.go`.
- Hecho: módulo completo → `api/internal/usuarios`, `web/src/features/usuarios` · 2026-12-25

### registros (en pantalla, «Auditoría» y «Accesos»)
- Qué: lista general de cambios con su detalle en un modal, y entradas, intentos fallidos y cierres de sesión. Solo lectura.
- API: `api/internal/registros/` — `GET /api/auditoria`, `GET /api/accesos`. Las filas las escriben `auditoria` y `auth`
  (los cierres de sesión, en `auth/service.go`: `sqlRevocarDeUsuario`, `sqlRevocarToken`).
- Web: `web/src/features/registros/` — `PantallaDeRegistros` (lo común: filtros, tabla o tarjetas, página),
  `AuditoriaPage`, `AccesosPage`, `textos.ts`.
- Para cambiar… una acción auditada nueva → su texto en `textos.ts`; un objeto nuevo → `OBJETOS` en `textos.ts`, `tipos` en
  `handler.go` y su `JOIN` en `consultas.go`; un resultado de acceso nuevo → además, los límites de `auth/limites.go`.
- Hecho: módulo completo → `api/internal/registros`, `web/src/features/registros` · 2026-12-25

### actualizacion (en pantalla, «Actualización»)
- Qué: versión instalada y publicada, instalar la nueva, pasos en vivo e historial. Solo Administrador.
- API: `api/internal/actualizacion/` — `/api/sistema/*`. Extra: `buzon.go` (carpeta compartida con el servidor). **No ejecuta
  nada** (`archtest/procesos_test.go`). `api/internal/version/`: la versión, puesta al construir. Se conecta en `cmd/api/main.go`.
- Servidor (root): `despliegue/actualizar.sh` (hace el trabajo), `comun.sh`, `instalar-actualizador.sh` (systemd).
- Web: `web/src/features/sistema/` — `ActualizacionPage`, `InsigniaDeVersion` + `useAvisoDeVersion` (aviso rojo del menú), `VersionInstalada` (pie del menú).
- Tablas: `actualizaciones` (0800).
- Spec/pruebas: `docs/modulos/actualizacion.md` · `scripts/probar-actualizador.sh` (git real y Docker simulado).
- Trampas: un paso nuevo del script va en `PASOS` de `actualizar.sh` y en `PASOS` de `ActualizacionPage.tsx`; un pedido
  sin fin bloquea los demás (índice único): lo cierra `sincronizar`.
