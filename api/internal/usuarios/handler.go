package usuarios

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/httpx"
)

// Handler expone las rutas de usuarios, roles y perfil.
type Handler struct {
	svc *Service
	cfg config.Config
	log *slog.Logger
}

// NewHandler construye el manejador.
func NewHandler(svc *Service, cfg config.Config, log *slog.Logger) *Handler {
	return &Handler{svc: svc, cfg: cfg, log: log}
}

// Register registra las rutas.
func (h *Handler) Register(mux *http.ServeMux, mw auth.Middlewares) {
	gestionar := func(ruta string, f http.HandlerFunc) {
		mux.Handle(ruta, mw.ConPermiso(authz.PermUsuariosGestionar)(f))
	}
	propio := func(ruta string, f http.HandlerFunc) { mux.Handle(ruta, mw.Autenticado(f)) }
	gestionar("GET /api/usuarios", h.listar)
	gestionar("POST /api/usuarios", h.crear)
	gestionar("GET /api/usuarios/{id}", h.conID(h.leer))
	gestionar("PUT /api/usuarios/{id}", h.conID(h.editar))
	gestionar("POST /api/usuarios/{id}/desactivar", h.conID(h.activar(false)))
	gestionar("POST /api/usuarios/{id}/restaurar", h.conID(h.activar(true)))
	gestionar("POST /api/usuarios/{id}/clave", h.conID(h.fijarClave))
	gestionar("GET /api/usuarios/{id}/historial", h.conID(h.historial))
	gestionar("GET /api/roles", h.roles)
	gestionar("POST /api/roles", h.crearRol)
	gestionar("PUT /api/roles/{id}", h.conID(h.editarRol))
	gestionar("DELETE /api/roles/{id}", h.conID(h.eliminarRol))
	propio("GET /api/perfil", h.perfil)
	propio("PUT /api/perfil", h.editarPerfil)
	propio("POST /api/perfil/clave", h.cambiarClave)
}

func (h *Handler) conID(f func(http.ResponseWriter, *http.Request, int64)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, ok := httpx.IDDeRuta(r, httpx.MaxIDInt64)
		if !ok {
			httpx.NoEncontrado(w)
			return
		}
		f(w, r, id)
	}
}

func (h *Handler) actor(r *http.Request) Actor {
	a := Actor{IP: httpx.ClientIP(r, h.cfg.TrustedProxies)}
	if p, ok := auth.PrincipalDe(r.Context()); ok {
		a.ID, a.SesionID, a.Rol = p.UsuarioID, p.SesionID, p.Rol
	}
	return a
}

// responder escribe v, o 204 si v es nil, o el error traducido.
func (h *Handler) responder(w http.ResponseWriter, r *http.Request, estado int, v any, err error) {
	var invalido *ErrValidacion
	var limite *ErrLimite
	switch {
	case err == nil && v == nil:
		w.WriteHeader(http.StatusNoContent)
	case err == nil:
		httpx.JSON(w, estado, v)
	case errors.As(err, &invalido):
		httpx.ErrorValidacion(w, invalido.Campos)
	case errors.As(err, &limite):
		httpx.ErrorReintento(w, "demasiados_intentos", "Demasiados intentos. Inténtalo más tarde.", limite.Segundos)
	case errors.Is(err, ErrSinPermiso):
		httpx.SinPermiso(w)
	case errors.Is(err, ErrNoExiste):
		httpx.NoEncontrado(w)
	case errors.Is(err, ErrCorreoDuplicado):
		httpx.Error(w, http.StatusConflict, "correo_duplicado", "Ya hay un usuario con ese correo.")
	case errors.Is(err, ErrUltimoAdministrador):
		httpx.Error(w, http.StatusConflict, "ultimo_administrador",
			"Es el único administrador activo. Nombra a otro antes de hacer este cambio.")
	case errors.Is(err, ErrAutoDesactivacion):
		httpx.Error(w, http.StatusConflict, "auto_desactivacion", "No puedes desactivar tu propia cuenta.")
	case errors.Is(err, ErrRolDuplicado):
		httpx.Error(w, http.StatusConflict, "rol_duplicado", "Ya hay un rol con ese nombre.")
	case errors.Is(err, ErrRolEnUso):
		httpx.Error(w, http.StatusConflict, "rol_en_uso", "Hay usuarios con este rol, activos o desactivados. Cámbiales el rol antes de eliminarlo.")
	case errors.Is(err, ErrRolFijo):
		httpx.Error(w, http.StatusConflict, "rol_fijo", "El rol Administrador no se puede cambiar ni eliminar.")
	default:
		h.log.Error("fallo en usuarios", "error", err, "id", httpx.RequestIDFrom(r.Context()))
		httpx.ErrorInterno(w)
	}
}

func leerFiltros(q url.Values) (Filtros, map[string]string) {
	campos := map[string]string{}
	f := Filtros{Estado: "activos", Orden: "nombre", Texto: strings.TrimSpace(q.Get("q"))}
	f.Page, f.PageSize = dbx.LeerPaginacion(q, campos)
	elegir := func(campo string, destino *string, validos ...string) {
		if v := q.Get(campo); v != "" {
			*destino = v
		}
		if *destino != "" && !slices.Contains(validos, *destino) {
			campos[campo] = "El valor no es válido."
		}
	}
	elegir("estado", &f.Estado, "activos", "inactivos", "todos")
	elegir("orden", &f.Orden, "nombre", "correo", "rol", "creado_en")
	dir := "asc"
	elegir("dir", &dir, "asc", "desc")
	f.Descendente = dir == "desc"
	if v := q.Get("rol"); v != "" {
		n, err := strconv.Atoi(v)
		if err != nil || n < 1 || n > maxIDRol {
			campos["rol"] = "El rol no existe."
		}
		f.Rol = n
	}
	if utf8.RuneCountInString(f.Texto) > dbx.QMaxCaracteres || !utf8.ValidString(f.Texto) || strings.ContainsRune(f.Texto, 0) {
		campos["q"] = "La búsqueda no es válida."
	}
	return f, campos
}

func (h *Handler) listar(w http.ResponseWriter, r *http.Request) {
	f, campos := leerFiltros(r.URL.Query())
	if len(campos) > 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	pagina, err := h.svc.Listar(r.Context(), h.actor(r), f)
	h.responder(w, r, http.StatusOK, pagina, err)
}

func (h *Handler) crear(w http.ResponseWriter, r *http.Request) {
	var in Alta
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	u, err := h.svc.Crear(r.Context(), h.actor(r), in)
	if err == nil {
		w.Header().Set("Location", fmt.Sprintf("/api/usuarios/%d", u.ID))
	}
	h.responder(w, r, http.StatusCreated, u, err)
}

func (h *Handler) leer(w http.ResponseWriter, r *http.Request, id int64) {
	u, err := h.svc.Leer(r.Context(), h.actor(r), id)
	h.responder(w, r, http.StatusOK, u, err)
}

func (h *Handler) editar(w http.ResponseWriter, r *http.Request, id int64) {
	var in Datos
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	u, err := h.svc.Editar(r.Context(), h.actor(r), id, in)
	h.responder(w, r, http.StatusOK, u, err)
}

func (h *Handler) activar(activo bool) func(http.ResponseWriter, *http.Request, int64) {
	return func(w http.ResponseWriter, r *http.Request, id int64) {
		u, err := h.svc.Activar(r.Context(), h.actor(r), id, activo)
		h.responder(w, r, http.StatusOK, u, err)
	}
}

func (h *Handler) fijarClave(w http.ResponseWriter, r *http.Request, id int64) {
	var in struct {
		Clave string `json:"clave"`
	}
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	h.responder(w, r, 0, nil, h.svc.FijarClave(r.Context(), h.actor(r), id, in.Clave))
}

func (h *Handler) historial(w http.ResponseWriter, r *http.Request, id int64) {
	campos := map[string]string{}
	page, size := dbx.LeerPaginacion(r.URL.Query(), campos)
	if len(campos) > 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	pagina, err := h.svc.Historial(r.Context(), h.actor(r), id, page, size)
	h.responder(w, r, http.StatusOK, pagina, err)
}

func (h *Handler) perfil(w http.ResponseWriter, r *http.Request) {
	u, err := h.svc.Perfil(r.Context(), h.actor(r))
	h.responder(w, r, http.StatusOK, u, err)
}

func (h *Handler) editarPerfil(w http.ResponseWriter, r *http.Request) {
	var in DatosPersonales
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	u, err := h.svc.EditarPerfil(r.Context(), h.actor(r), in)
	h.responder(w, r, http.StatusOK, u, err)
}

func (h *Handler) cambiarClave(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Actual string `json:"clave_actual"`
		Nueva  string `json:"clave_nueva"`
	}
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	h.responder(w, r, 0, nil, h.svc.CambiarClave(r.Context(), h.actor(r), in.Actual, in.Nueva))
}
