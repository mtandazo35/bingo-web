package auth

import (
	"errors"
	"log/slog"
	"net/http"
	"strconv"
	"unicode/utf8"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/httpx"
)

const maxClaveLogin = 72

// Handler expone las rutas de autenticación.
type Handler struct {
	svc *Service
	cfg config.Config
	log *slog.Logger
}

// NewHandler construye el manejador de autenticación.
func NewHandler(svc *Service, cfg config.Config) *Handler {
	return &Handler{svc: svc, cfg: cfg, log: svc.log}
}

// ConLogger configura el registro del manejador.
func (h *Handler) ConLogger(log *slog.Logger) *Handler {
	if log != nil {
		h.log = log
	}
	return h
}

// Register registra las rutas de autenticación.
func (h *Handler) Register(mux *http.ServeMux, mw Middlewares) {
	mux.HandleFunc("POST /api/auth/login", h.login)
	mux.HandleFunc("POST /api/auth/logout", h.logout)
	mux.Handle("GET /api/auth/me", mw.Autenticado(http.HandlerFunc(h.me)))
}

type entradaLogin struct {
	Correo string `json:"correo"`
	Clave  string `json:"clave"`
}

type respuestaUsuario struct {
	Usuario Me `json:"usuario"`
}

func (h *Handler) login(w http.ResponseWriter, r *http.Request) {
	var in entradaLogin
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	campos := map[string]string{}
	n := utf8.RuneCountInString(NormalizarCorreo(in.Correo))
	if n == 0 {
		campos["correo"] = "El correo es obligatorio."
	} else if n > maxCorreo {
		campos["correo"] = "Máximo 100 caracteres."
	}
	if len(in.Clave) == 0 {
		campos["clave"] = "La contraseña es obligatoria."
	} else if len(in.Clave) > maxClaveLogin {
		campos["clave"] = "Máximo 72 bytes."
	}
	if len(campos) != 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	token := ""
	if c, err := r.Cookie(NombreCookie); err == nil {
		token = c.Value
	}
	sesion, err := h.svc.Login(r.Context(), ParamsLogin{
		Correo: in.Correo, Clave: in.Clave, IP: httpx.ClientIP(r, h.cfg.TrustedProxies),
		UserAgent: r.UserAgent(), TokenActual: token,
	})
	var bloqueado *ErrBloqueado
	switch {
	case errors.As(err, &bloqueado):
		httpx.ErrorReintento(w, "demasiados_intentos", "Demasiados intentos. Inténtalo más tarde.",
			bloqueado.Segundos())
	case errors.Is(err, ErrServidorOcupado):
		w.Header().Set("Retry-After", strconv.Itoa(ReintentoServidorOcupado))
		httpx.Error(w, http.StatusServiceUnavailable, "servidor_ocupado", "El servidor está ocupado.")
	case errors.Is(err, ErrCredenciales):
		httpx.Error(w, http.StatusUnauthorized, "credenciales_invalidas", "Correo o contraseña incorrectos.")
	case err != nil:
		h.log.Error("fallo al iniciar sesión", "error", err, "id", httpx.RequestIDFrom(r.Context()))
		httpx.ErrorInterno(w)
	default:
		http.SetCookie(w, h.svc.CookieDeSesion(sesion.Token, sesion.Expira))
		httpx.JSON(w, http.StatusOK, respuestaUsuario{Usuario: sesion.Usuario.Me()})
	}
}

func (h *Handler) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(NombreCookie); err == nil {
		// Aunque el navegador se vaya a mitad, la sesión se cierra.
		fin, cancelar := contextoDeCierre(r.Context())
		defer cancelar()
		if err := h.svc.Logout(fin, c.Value); err != nil {
			// La sesión sigue viva: decir que se cerró sería falso. La cookie se conserva para reintentar.
			h.log.Error("fallo al cerrar sesión", "error", err, "id", httpx.RequestIDFrom(r.Context()))
			httpx.ErrorInterno(w)
			return
		}
	}
	http.SetCookie(w, h.svc.CookieBorrada())
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) me(w http.ResponseWriter, r *http.Request) {
	p, ok := PrincipalDe(r.Context())
	if !ok {
		httpx.NoAutenticado(w)
		return
	}
	httpx.JSON(w, http.StatusOK, respuestaUsuario{Usuario: p.Me()})
}
