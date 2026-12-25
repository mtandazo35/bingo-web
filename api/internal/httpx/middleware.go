package httpx

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"regexp"
	"runtime/debug"
	"strings"
	"time"
)

// Middleware envuelve un manejador.
type Middleware func(http.Handler) http.Handler

// Chain aplica los middlewares a h. El PRIMERO de la lista es el más externo
// (el primero en ver la petición).
func Chain(h http.Handler, mws ...Middleware) http.Handler {
	for i := len(mws) - 1; i >= 0; i-- {
		h = mws[i](h)
	}
	return h
}

// ---------------------------------------------------------------- RequestID

type ctxKeyID struct{}

var reIDValido = regexp.MustCompile(`^[A-Za-z0-9-]{8,64}$`)

// RequestID asigna un identificador a cada petición (se reutiliza el de entrada
// si es razonable) y lo devuelve en la cabecera X-Request-ID.
func RequestID() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			id := r.Header.Get("X-Request-ID")
			if !reIDValido.MatchString(id) {
				b := make([]byte, 8)
				_, _ = rand.Read(b)
				id = hex.EncodeToString(b)
			}
			w.Header().Set("X-Request-ID", id)
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), ctxKeyID{}, id)))
		})
	}
}

// RequestIDFrom devuelve el identificador de la petición ("" si no hay).
func RequestIDFrom(ctx context.Context) string {
	id, _ := ctx.Value(ctxKeyID{}).(string)
	return id
}

// ------------------------------------------------------------------ Recover

// Recover convierte un panic en un 500 genérico y deja el detalle en el log.
func Recover(log *slog.Logger) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if v := recover(); v != nil {
					log.Error("panic en un manejador", "panic", v, "id", RequestIDFrom(r.Context()),
						"ruta", r.URL.Path, "pila", string(debug.Stack()))
					ErrorInterno(w)
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

// ------------------------------------------------------ CabecerasSeguridad

// CabecerasSeguridad añade las cabeceras de seguridad de una API JSON y evita
// que ninguna respuesta se guarde en cachés.
func CabecerasSeguridad() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			h := w.Header()
			h.Set("X-Content-Type-Options", "nosniff")
			h.Set("X-Frame-Options", "DENY")
			h.Set("Referrer-Policy", "no-referrer")
			h.Set("Cache-Control", "no-store")
			h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
			next.ServeHTTP(w, r)
		})
	}
}

// ------------------------------------------------------------------- CSRF

// CabeceraCSRF es la cabecera que deben llevar las peticiones que modifican datos.
const CabeceraCSRF = "X-Requested-With"

// ValorCSRF es el valor esperado en CabeceraCSRF.
const ValorCSRF = "bingo-web"

// RequerirCSRF exige la cabecera X-Requested-With: bingo-web en toda petición
// que no sea GET, HEAD u OPTIONS. Un navegador no puede enviar una cabecera
// personalizada entre orígenes sin CORS (que no está habilitado), y con la cookie
// SameSite=Lax una página ajena no puede forzar peticiones con la sesión.
func RequerirCSRF() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.Method {
			case http.MethodGet, http.MethodHead, http.MethodOptions:
			default:
				if r.Header.Get(CabeceraCSRF) != ValorCSRF {
					Error(w, http.StatusForbidden, "csrf", "Petición rechazada por seguridad. Recarga la página e inténtalo de nuevo.")
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// -------------------------------------------------------------- ErroresJSON

// ErroresJSON convierte en JSON los 404 y 405 de texto plano que genera el
// ServeMux cuando ninguna ruta coincide, para cumplir el formato único de error.
func ErroresJSON() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			next.ServeHTTP(&escritorErrores{ResponseWriter: w}, r)
		})
	}
}

type escritorErrores struct {
	http.ResponseWriter
	reemplazado bool
}

func (e *escritorErrores) WriteHeader(code int) {
	ct := e.Header().Get("Content-Type")
	if (code == http.StatusNotFound || code == http.StatusMethodNotAllowed) && strings.HasPrefix(ct, "text/plain") {
		e.reemplazado = true
		e.Header().Del("Content-Length")
		if code == http.StatusNotFound {
			NoEncontrado(e.ResponseWriter)
		} else {
			Error(e.ResponseWriter, code, "metodo_no_permitido", "Ese método no está permitido en esta ruta.")
		}
		return
	}
	e.ResponseWriter.WriteHeader(code)
}

func (e *escritorErrores) Write(b []byte) (int, error) {
	if e.reemplazado {
		return len(b), nil // se descarta el cuerpo de texto plano original
	}
	return e.ResponseWriter.Write(b)
}

func (e *escritorErrores) Unwrap() http.ResponseWriter { return e.ResponseWriter }

// ---------------------------------------------------------------------- Log

type escritorEstado struct {
	http.ResponseWriter
	status int
}

func (e *escritorEstado) WriteHeader(code int) {
	if e.status == 0 {
		e.status = code
	}
	e.ResponseWriter.WriteHeader(code)
}

func (e *escritorEstado) Write(b []byte) (int, error) {
	if e.status == 0 {
		e.status = http.StatusOK
	}
	return e.ResponseWriter.Write(b)
}

func (e *escritorEstado) Unwrap() http.ResponseWriter { return e.ResponseWriter }

// Log escribe una línea por petición: método, ruta, estado, duración, IP e id.
// NO registra cuerpos, cabeceras, cookies ni la cadena de consulta, que pueden
// contener datos personales o secretos.
func Log(log *slog.Logger, confiables []netip.Prefix) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			inicio := time.Now()
			ew := &escritorEstado{ResponseWriter: w}
			next.ServeHTTP(ew, r)
			if ew.status == 0 {
				ew.status = http.StatusOK
			}
			log.Info("petición", "metodo", r.Method, "ruta", r.URL.Path, "estado", ew.status,
				"ms", time.Since(inicio).Milliseconds(), "ip", ClientIP(r, confiables),
				"id", RequestIDFrom(r.Context()))
		})
	}
}

// ----------------------------------------------------------------- ClientIP

// ClientIP devuelve la IP del cliente. Usa la de la conexión; solo si esa
// conexión viene de un proxy de confianza se lee X-Forwarded-For, de derecha a
// izquierda, y se toma la primera dirección que NO sea de confianza (lo de la
// izquierda lo puede escribir el cliente).
func ClientIP(r *http.Request, confiables []netip.Prefix) string {
	remota := ipDe(r.RemoteAddr)
	if !remota.IsValid() {
		return ""
	}
	if !esConfiable(remota, confiables) {
		return remota.String()
	}
	partes := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
	for i := len(partes) - 1; i >= 0; i-- {
		a, err := netip.ParseAddr(strings.TrimSpace(partes[i]))
		if err != nil {
			continue
		}
		a = a.Unmap()
		if !esConfiable(a, confiables) {
			return a.String()
		}
	}
	return remota.String()
}

func ipDe(hostPort string) netip.Addr {
	host, _, err := net.SplitHostPort(hostPort)
	if err != nil {
		host = hostPort
	}
	a, err := netip.ParseAddr(host)
	if err != nil {
		return netip.Addr{}
	}
	return a.Unmap()
}

func esConfiable(a netip.Addr, confiables []netip.Prefix) bool {
	for _, p := range confiables {
		if p.Contains(a) {
			return true
		}
	}
	return false
}
