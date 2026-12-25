package auth

import (
	"errors"
	"log/slog"
	"net/http"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/httpx"
)

// Middlewares agrupa lo que los manejadores de cada módulo necesitan para proteger sus rutas. Se construye una vez
// en la aplicación.
type Middlewares struct {
	// Autenticado exige una sesión válida y deja el Principal en el contexto.
	Autenticado httpx.Middleware
	// ConPermiso exige una sesión válida Y el permiso indicado.
	ConPermiso func(authz.Permiso) httpx.Middleware
}

// NewMiddlewares construye los middlewares con el Authenticator indicado.
func NewMiddlewares(a Authenticator, log *slog.Logger) Middlewares {
	return Middlewares{
		Autenticado: RequireAuth(a, log),
		ConPermiso: func(p authz.Permiso) httpx.Middleware {
			return func(next http.Handler) http.Handler {
				return RequireAuth(a, log)(RequirePermiso(p)(next))
			}
		},
	}
}

// RequireAuth responde 401 `no_autenticado` si no hay sesión válida y, si la hay, deja el Principal en el contexto
// de la petición. Un usuario con un rol que no existe en el catálogo no entra (401).
func RequireAuth(a Authenticator, log *slog.Logger) httpx.Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			p, err := a.Autenticar(r)
			if err != nil {
				if errors.Is(err, ErrNoAutenticado) {
					httpx.NoAutenticado(w)
					return
				}
				log.Error("fallo al autenticar la petición", "error", err, "id", httpx.RequestIDFrom(r.Context()))
				httpx.ErrorInterno(w)
				return
			}
			if p == nil || !p.Rol.Valido() {
				httpx.NoAutenticado(w)
				return
			}
			next.ServeHTTP(w, r.WithContext(ContextoConPrincipal(r.Context(), p)))
		})
	}
}

// RequirePermiso responde 403 `sin_permiso` si el rol del usuario no incluye el permiso. Debe ir DENTRO de
// RequireAuth (si no hay Principal responde 401).
func RequirePermiso(p authz.Permiso) httpx.Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			pr, ok := PrincipalDe(r.Context())
			if !ok {
				httpx.NoAutenticado(w)
				return
			}
			if !pr.Rol.Tiene(p) {
				httpx.SinPermiso(w)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}
