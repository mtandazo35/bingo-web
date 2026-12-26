package juego

import (
	"errors"
	"log/slog"
	"net/http"
	"regexp"
	"strconv"
	"strings"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/httpx"
)

// formaCodigo es la del código impreso en la hoja (eventos.generarCodigo).
var (
	formaCodigo = regexp.MustCompile(`^[2-9A-HJKMNP-Z]{8}$`)
	formaNumero = regexp.MustCompile(`^[0-9]{1,7}$`)
)

// Handler expone las rutas del juego, bajo /api/eventos/{id}/juego.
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
	const base = "/api/eventos/{id}/juego"
	leer := func(permiso authz.Permiso, ruta string, f func(*http.Request, int64) (any, error)) {
		mux.Handle("GET "+base+ruta, mw.ConPermiso(permiso)(h.conID(func(w http.ResponseWriter, r *http.Request, id int64) {
			v, err := f(r, id)
			h.responder(w, r, v, err)
		})))
	}
	cambiar := func(ruta string, f func(*http.Request, Actor, int64, cuerpo) (Estado, error)) {
		mux.Handle("POST "+base+ruta, mw.ConPermiso(authz.PermEventosJugar)(h.conID(func(w http.ResponseWriter, r *http.Request, id int64) {
			var in cuerpo
			if !httpx.DecodeJSON(w, r, &in) {
				return
			}
			e, err := f(r, h.actor(r), id, in)
			h.responder(w, r, e, err)
		})))
	}
	ver := func(ruta string, f func(*http.Request, int64) (any, error)) { leer(authz.PermEventosVer, ruta, f) }
	ver("", func(r *http.Request, id int64) (any, error) { return h.svc.Estado(r.Context(), id) })
	// Dice qué hojas ganan: solo para quien dirige la jugada, no para quien puede descargar hojas.
	leer(authz.PermEventosJugar, "/completos", func(r *http.Request, id int64) (any, error) { return h.svc.Completos(r.Context(), id) })
	// Sirve el número de hoja (hasta 7 cifras) o el código, que siempre tiene 8 caracteres.
	ver("/hoja/{codigo}", func(r *http.Request, id int64) (any, error) {
		if v := r.PathValue("codigo"); formaNumero.MatchString(v) {
			n, err := strconv.Atoi(v)
			if err != nil {
				return nil, ErrNoExiste
			}
			return h.svc.Comprobar(r.Context(), id, "", n)
		}
		codigo, err := leerCodigo(r.PathValue("codigo"))
		if err != nil {
			return nil, err
		}
		return h.svc.Comprobar(r.Context(), id, codigo, 0)
	})
	cambiar("/abrir", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Abrir(r.Context(), a, id, in.Modalidad, in.Sigue, in.Tablas, in.Desde, in.Hasta)
	})
	cambiar("/cantar", func(r *http.Request, _ Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Cantar(r.Context(), id, in.Partida, in.Numero, in.Cantadas)
	})
	cambiar("/anular", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Anular(r.Context(), a, id, in.Partida, in.Cantadas)
	})
	cambiar("/cerrar", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Cerrar(r.Context(), a, id, in.Partida)
	})
	cambiar("/reabrir", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Reabrir(r.Context(), a, id, in.Partida)
	})
	cambiar("/terminar", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Terminar(r.Context(), a, id, in.Partida, true)
	})
	cambiar("/continuar", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.Terminar(r.Context(), a, id, in.Partida, false)
	})
	cambiar("/premiar", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		// Sin código se anota por el número de hoja: es la que el tablero ya dio por completa.
		codigo := ""
		if in.Codigo != "" || in.Hoja == 0 {
			var err error
			if codigo, err = leerCodigo(in.Codigo); err != nil {
				return Estado{}, err
			}
		}
		return h.svc.Premiar(r.Context(), a, id, in.Partida, codigo, in.Hoja, in.Tabla)
	})
	cambiar("/quitar-premio", func(r *http.Request, a Actor, id int64, in cuerpo) (Estado, error) {
		return h.svc.QuitarPremio(r.Context(), a, id, in.Partida, in.Hoja, in.Tabla)
	})
}

// cuerpo reúne los datos de todas las acciones; cada una lee los suyos.
type cuerpo struct {
	Partida   int64  `json:"partida"`
	Tabla     int    `json:"tabla"`
	Tablas    []int  `json:"tablas"`
	Modalidad string `json:"modalidad"`
	Sigue     string `json:"sigue"`
	Desde     int    `json:"desde"`
	Hasta     int    `json:"hasta"`
	Numero    int    `json:"numero"`
	Cantadas  int    `json:"cantadas"`
	Codigo    string `json:"codigo"`
	Hoja      int    `json:"hoja"`
}

// leerCodigo normaliza el código; uno mal escrito no es de ninguna hoja.
func leerCodigo(s string) (string, error) {
	s = strings.ToUpper(strings.TrimSpace(s))
	if !formaCodigo.MatchString(s) {
		return "", ErrNoExiste
	}
	return s, nil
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
		a.ID = p.UsuarioID
	}
	return a
}

// conflictos son los rechazos por el estado del juego: 409 con su código y su texto.
var conflictos = []struct {
	err             error
	codigo, mensaje string
}{
	{ErrArchivado, "evento_archivado", "El bingo está archivado. Restáuralo primero."},
	{ErrTerminado, "bingo_terminado", "El bingo ya terminó. Continúalo para jugar otra vez."},
	{ErrSinHojas, "sin_hojas", "Genera las hojas antes de empezar a jugar."},
	{ErrAbierta, "partida_abierta", "Ya hay una jugada en curso. Ciérrala antes de empezar otra."},
	{ErrCerrada, "partida_cerrada", "La jugada ya está cerrada."},
	{ErrCambio, "partida_cambio", "La jugada cambió mientras tanto. Revisa el tablero y vuelve a intentarlo."},
	{ErrRepetida, "numero_repetido", "Ese número ya se cantó."},
	{ErrSinBolas, "sin_numeros", "No quedan números."},
	{ErrConGanadores, "con_ganadores", "Ya hay ganadores anotados. Quítalos antes de anular un número."},
	{ErrIncompleto, "carton_incompleto", "A esa tabla le faltan números o no entra en esta jugada."},
}

func (h *Handler) responder(w http.ResponseWriter, r *http.Request, v any, err error) {
	if err == nil {
		httpx.JSON(w, http.StatusOK, v)
		return
	}
	for _, c := range conflictos {
		if errors.Is(err, c.err) {
			httpx.Error(w, http.StatusConflict, c.codigo, c.mensaje)
			return
		}
	}
	switch {
	case errors.Is(err, ErrNoExiste):
		httpx.NoEncontrado(w)
	case errors.Is(err, ErrRango):
		httpx.ErrorValidacion(w, map[string]string{"hasta": "Elige hojas que ya estén generadas, de menor a mayor."})
	case errors.Is(err, ErrModalidad):
		httpx.ErrorValidacion(w, map[string]string{"modalidad": "Una de las tablas elegidas no tiene las casillas que pide esa modalidad."})
	case errors.Is(err, ErrInvalido):
		httpx.ErrorValidacion(w, map[string]string{"valor": "Ese número o esa tabla no existe en este bingo."})
	default:
		h.log.Error("fallo en juego", "error", err, "id", httpx.RequestIDFrom(r.Context()))
		httpx.ErrorInterno(w)
	}
}
