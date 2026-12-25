package actualizacion

import (
	"errors"
	"log/slog"
	"net/http"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/httpx"
)

// Handler expone las rutas de /api/sistema.
type Handler struct {
	svc *Service
	cfg config.Config
	log *slog.Logger
}

// NewHandler construye el manejador.
func NewHandler(svc *Service, cfg config.Config, log *slog.Logger) *Handler {
	return &Handler{svc: svc, cfg: cfg, log: log}
}

// Register registra las rutas. La versión instalada la ve cualquiera con sesión; el resto, el Administrador.
func (h *Handler) Register(mux *http.ServeMux, mw auth.Middlewares) {
	mux.Handle("GET /api/sistema/version", mw.Autenticado(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		httpx.JSON(w, http.StatusOK, h.svc.instalada)
	})))
	admin := mw.ConPermiso(authz.PermSistemaActualizar)
	mux.Handle("GET /api/sistema/actualizacion", admin(http.HandlerFunc(h.ver)))
	mux.Handle("GET /api/sistema/actualizacion/historial", admin(http.HandlerFunc(h.historial)))
	mux.Handle("POST /api/sistema/actualizacion/comprobar", admin(http.HandlerFunc(h.comprobar)))
	mux.Handle("POST /api/sistema/actualizacion", admin(http.HandlerFunc(h.pedir)))
}

func quienEs(r *http.Request) auth.Principal {
	if p, ok := auth.PrincipalDe(r.Context()); ok {
		return *p
	}
	return auth.Principal{}
}

func (h *Handler) responder(w http.ResponseWriter, r *http.Request, estado int, cuerpo any, err error) {
	switch {
	case err == nil:
		httpx.JSON(w, estado, cuerpo)
	case errors.Is(err, ErrSinPermiso):
		httpx.SinPermiso(w)
	case errors.Is(err, ErrEnCurso):
		httpx.Error(w, http.StatusConflict, "actualizacion_en_curso", "Ya hay una actualización en curso.")
	case errors.Is(err, ErrAnterior):
		httpx.Error(w, http.StatusConflict, "version_anterior", "Esa versión es anterior a la instalada.")
	case errors.Is(err, ErrSinNovedades):
		httpx.Error(w, http.StatusConflict, "sin_novedades", "Esa versión ya está instalada.")
	case errors.Is(err, ErrNoDisponible):
		httpx.Error(w, http.StatusUnprocessableEntity, "version_no_disponible", "Esa versión ya no es la publicada. Vuelve a comprobar.")
	case errors.Is(err, ErrSinActualizador):
		httpx.Error(w, http.StatusServiceUnavailable, "actualizador_no_disponible",
			"El servicio de actualización del servidor no está instalado o no responde.")
	default:
		h.log.Error("fallo en actualizaciones", "error", err, "id", httpx.RequestIDFrom(r.Context()))
		httpx.ErrorInterno(w)
	}
}

func (h *Handler) ver(w http.ResponseWriter, r *http.Request) {
	v, err := h.svc.Ver(r.Context(), quienEs(r))
	h.responder(w, r, http.StatusOK, v, err)
}

func (h *Handler) historial(w http.ResponseWriter, r *http.Request) {
	campos := map[string]string{}
	page, pageSize := dbx.LeerPaginacion(r.URL.Query(), campos)
	if len(campos) > 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	p, err := h.svc.Historial(r.Context(), quienEs(r), page, pageSize)
	h.responder(w, r, http.StatusOK, p, err)
}

func (h *Handler) comprobar(w http.ResponseWriter, r *http.Request) {
	h.responder(w, r, http.StatusAccepted, struct{}{}, h.svc.Comprobar(r.Context(), quienEs(r)))
}

func (h *Handler) pedir(w http.ResponseWriter, r *http.Request) {
	var entrada struct {
		Version string `json:"version"`
	}
	if !httpx.DecodeJSON(w, r, &entrada) {
		return
	}
	err := h.svc.Pedir(r.Context(), quienEs(r), entrada.Version, httpx.ClientIP(r, h.cfg.TrustedProxies))
	h.responder(w, r, http.StatusAccepted, struct{}{}, err)
}
