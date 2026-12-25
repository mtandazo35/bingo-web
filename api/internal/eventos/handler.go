package eventos

import (
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/hojapdf"
	"bingo-web.local/api/internal/httpx"
	"bingo-web.local/api/internal/qr"
)

// Handler expone las rutas de eventos.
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
	ver := func(ruta string, f http.HandlerFunc) { mux.Handle(ruta, mw.ConPermiso(authz.PermEventosVer)(f)) }
	gestionar := func(ruta string, f http.HandlerFunc) {
		mux.Handle(ruta, mw.ConPermiso(authz.PermEventosGestionar)(f))
	}
	ver("GET /api/eventos", h.listar)
	ver("GET /api/eventos/{id}", h.conID(h.leer))
	ver("GET /api/eventos/{id}/logo", h.conID(h.logo))
	ver("GET /api/eventos/{id}/hojas/{numero}", h.conID(h.hoja))
	ver("GET /api/eventos/{id}/pdf", h.conID(h.pdf))
	ver("GET /api/eventos/{id}/muestra", h.conID(h.muestra))
	gestionar("POST /api/eventos", h.crear)
	gestionar("PUT /api/eventos/{id}", h.conID(h.editar))
	gestionar("DELETE /api/eventos/{id}", h.conID(h.eliminar))
	gestionar("POST /api/eventos/{id}/duplicar", h.conID(h.duplicar))
	gestionar("POST /api/eventos/{id}/archivar", h.conID(h.archivar(true)))
	gestionar("POST /api/eventos/{id}/restaurar", h.conID(h.archivar(false)))
	gestionar("PUT /api/eventos/{id}/logo", h.conID(h.ponerLogo))
	gestionar("DELETE /api/eventos/{id}/logo", h.conID(h.quitarLogo))
	gestionar("POST /api/eventos/{id}/hojas", h.conID(h.generar))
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

func (h *Handler) fallo(w http.ResponseWriter, r *http.Request, err error) {
	var v *ErrValidacion
	switch {
	case errors.As(err, &v):
		httpx.ErrorValidacion(w, v.Campos)
	case errors.Is(err, ErrNoExiste):
		httpx.NoEncontrado(w)
	case errors.Is(err, ErrConHojas):
		httpx.Error(w, http.StatusConflict, "evento_con_hojas",
			"Ya hay hojas generadas: no se pueden cambiar las tablas, las figuras ni el número inicial. Duplica el evento para hacerlo.")
	case errors.Is(err, ErrArchivado):
		httpx.Error(w, http.StatusConflict, "evento_archivado", "El evento está archivado. Restáuralo primero.")
	case errors.Is(err, ErrEnJuego):
		httpx.Error(w, http.StatusConflict, "partida_abierta", "Hay una partida en curso. Ciérrala primero en el tablero.")
	case errors.Is(err, ErrActivo):
		httpx.Error(w, http.StatusConflict, "evento_activo", "Archiva el evento antes de eliminarlo.")
	case errors.Is(err, ErrFiguraInsuficiente):
		httpx.Error(w, http.StatusConflict, "figura_insuficiente",
			"La figura tiene muy pocas casillas para tantos cartones distintos. Usa una con más casillas o genera menos hojas.")
	default:
		h.log.Error("fallo en eventos", "error", err, "id", httpx.RequestIDFrom(r.Context()))
		httpx.ErrorInterno(w)
	}
}

func (h *Handler) responder(w http.ResponseWriter, r *http.Request, estado int, e Evento, err error) {
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	httpx.JSON(w, estado, e)
}

func (h *Handler) listar(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	campos := map[string]string{}
	page, pageSize := dbx.LeerPaginacion(q, campos)
	texto := strings.TrimSpace(q.Get("q"))
	if utf8.RuneCountInString(texto) > dbx.QMaxCaracteres || !utf8.ValidString(texto) || strings.ContainsRune(texto, 0) {
		campos["q"] = "La búsqueda no es válida."
	}
	archivados := q.Get("archivados")
	if archivados != "" && archivados != "0" && archivados != "1" {
		campos["archivados"] = "Debe ser 0 o 1."
	}
	if len(campos) > 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	pagina, err := h.svc.Listar(r.Context(), archivados == "1", texto, page, pageSize)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, pagina)
}

func (h *Handler) leer(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.Leer(r.Context(), id)
	h.responder(w, r, http.StatusOK, e, err)
}

func (h *Handler) crear(w http.ResponseWriter, r *http.Request) {
	var in Entrada
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	e, err := h.svc.Crear(r.Context(), h.actor(r), in)
	h.responder(w, r, http.StatusCreated, e, err)
}

func (h *Handler) editar(w http.ResponseWriter, r *http.Request, id int64) {
	var in Entrada
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	e, err := h.svc.Editar(r.Context(), h.actor(r), id, in)
	h.responder(w, r, http.StatusOK, e, err)
}

func (h *Handler) duplicar(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.Duplicar(r.Context(), h.actor(r), id)
	h.responder(w, r, http.StatusCreated, e, err)
}

func (h *Handler) archivar(archivar bool) func(http.ResponseWriter, *http.Request, int64) {
	return func(w http.ResponseWriter, r *http.Request, id int64) {
		e, err := h.svc.Archivar(r.Context(), h.actor(r), id, archivar)
		h.responder(w, r, http.StatusOK, e, err)
	}
}

func (h *Handler) eliminar(w http.ResponseWriter, r *http.Request, id int64) {
	if err := h.svc.Eliminar(r.Context(), h.actor(r), id); err != nil {
		h.fallo(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) ponerLogo(w http.ResponseWriter, r *http.Request, id int64) {
	var in struct {
		Imagen string `json:"imagen"`
	}
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	datos, err := base64.StdEncoding.DecodeString(in.Imagen)
	if err != nil || len(datos) == 0 {
		httpx.ErrorValidacion(w, map[string]string{"imagen": "La imagen no es válida."})
		return
	}
	e, err := h.svc.PonerLogo(r.Context(), h.actor(r), id, datos)
	h.responder(w, r, http.StatusOK, e, err)
}

func (h *Handler) quitarLogo(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.PonerLogo(r.Context(), h.actor(r), id, nil)
	h.responder(w, r, http.StatusOK, e, err)
}

func (h *Handler) logo(w http.ResponseWriter, r *http.Request, id int64) {
	b, err := h.svc.Logo(r.Context(), id)
	if err == nil && b == nil {
		err = ErrNoExiste
	}
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	_, _ = w.Write(b)
}

func (h *Handler) generar(w http.ResponseWriter, r *http.Request, id int64) {
	var in struct {
		Cantidad int `json:"cantidad"`
	}
	if !httpx.DecodeJSON(w, r, &in) {
		return
	}
	e, err := h.svc.Generar(r.Context(), h.actor(r), id, in.Cantidad)
	h.responder(w, r, http.StatusCreated, e, err)
}

func (h *Handler) hoja(w http.ResponseWriter, r *http.Request, id int64) {
	n, err := strconv.Atoi(r.PathValue("numero"))
	if err != nil || n < 1 || n > maxNumero+MaxHojasPorEvento {
		httpx.NoEncontrado(w)
		return
	}
	hojas, err := h.svc.Hojas(r.Context(), id, n, n)
	if err == nil && len(hojas) == 0 {
		err = ErrNoExiste
	}
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, hojas[0])
}

func (h *Handler) pdf(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.Leer(r.Context(), id)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	campos := map[string]string{}
	leer := func(campo string) int {
		n, err := strconv.Atoi(r.URL.Query().Get(campo))
		if err != nil || n < 1 || n > maxNumero+MaxHojasPorEvento {
			campos[campo] = "Debe ser un número de hoja."
		}
		return n
	}
	desde, hasta := leer("desde"), leer("hasta")
	if len(campos) == 0 && hasta < desde {
		campos["hasta"] = "Debe ser igual o mayor que «desde»."
	}
	if len(campos) == 0 && hasta-desde+1 > MaxHojasPorPDF {
		campos["hasta"] = fmt.Sprintf("Máximo %d hojas por archivo.", MaxHojasPorPDF)
	}
	if len(campos) > 0 {
		httpx.ErrorValidacion(w, campos)
		return
	}
	hojas, err := h.svc.Hojas(r.Context(), id, desde, hasta)
	if err == nil && len(hojas) == 0 {
		err = ErrNoExiste
	}
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	h.enviarPDF(w, r, e, hojas, fmt.Sprintf("bingo-%d-hojas-%d-a-%d.pdf", id, hojas[0].Numero, hojas[len(hojas)-1].Numero))
}

func (h *Handler) muestra(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.Leer(r.Context(), id)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	hoja, err := Muestra(e)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	h.enviarPDF(w, r, e, []Hoja{hoja}, fmt.Sprintf("bingo-%d-muestra.pdf", id))
}

func (h *Handler) enviarPDF(w http.ResponseWriter, r *http.Request, e Evento, hojas []Hoja, nombre string) {
	logo, err := h.svc.Logo(r.Context(), e.ID)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	d := hojapdf.Diseno{Titulo: e.Titulo, Subtitulo: e.Subtitulo, Organizador: e.Organizador, Lugar: e.Lugar,
		Fecha: e.Fecha, Hora: e.Hora, Valor: e.Valor, Nota: e.Nota, Centro: e.Centro, Premios: e.Premios, Color: e.Color,
		Logo: logo}
	paginas := make([]hojapdf.Hoja, len(hojas))
	for i, x := range hojas {
		paginas[i] = hojapdf.Hoja{Numero: x.Numero, Codigo: x.Codigo, Cartones: x.Cartones, QR: textoQR(h.cfg.PublicURL, e.ID, x)}
	}
	b, err := hojapdf.Generar(d, paginas)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", `attachment; filename="`+nombre+`"`)
	w.Header().Set("Content-Length", strconv.Itoa(len(b)))
	_, _ = w.Write(b)
}

// textoQR es lo que lleva el QR: el enlace que comprueba la hoja o, sin dirección pública, solo el código.
func textoQR(direccion string, evento int64, x Hoja) string {
	enlace := fmt.Sprintf("%s/eventos/%d/juego?hoja=%s", direccion, evento, x.Codigo)
	if direccion == "" || x.Numero == 0 || len(enlace) > qr.MaxBytes {
		return x.Codigo
	}
	return enlace
}
