package eventos

import (
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/hojapdf"
	"bingo-web.local/api/internal/httpx"
	"bingo-web.local/api/internal/qr"
)

const (
	pdfsALaVez  = 2
	esperaDePDF = 15 * time.Second
)

// Handler expone las rutas de eventos.
type Handler struct {
	svc *Service
	cfg config.Config
	log *slog.Logger
	// pdfs limita cuántos PDF se arman a la vez: cada uno vive entero en memoria.
	pdfs chan struct{}
}

// NewHandler construye el manejador.
func NewHandler(svc *Service, cfg config.Config, log *slog.Logger) *Handler {
	return &Handler{svc: svc, cfg: cfg, log: log, pdfs: make(chan struct{}, pdfsALaVez)}
}

// turnoDePDF espera sitio para armar un PDF y devuelve cómo soltarlo; si no lo hay a tiempo, ya respondió 503.
func (h *Handler) turnoDePDF(w http.ResponseWriter, r *http.Request) (func(), bool) {
	limite := time.NewTimer(esperaDePDF)
	defer limite.Stop()
	select {
	case h.pdfs <- struct{}{}:
		return sync.OnceFunc(func() { <-h.pdfs }), true
	case <-r.Context().Done():
	case <-limite.C:
	}
	httpx.Error(w, http.StatusServiceUnavailable, "servidor_ocupado", "Se están preparando otros PDF. Inténtalo de nuevo en unos segundos.")
	return nil, false
}

// Register registra las rutas.
func (h *Handler) Register(mux *http.ServeMux, mw auth.Middlewares) {
	ver := func(ruta string, f http.HandlerFunc) { mux.Handle(ruta, mw.ConPermiso(authz.PermEventosVer)(f)) }
	gestionar := func(ruta string, f http.HandlerFunc) {
		mux.Handle(ruta, mw.ConPermiso(authz.PermEventosGestionar)(f))
	}
	ver("GET /api/eventos", h.listar)
	ver("GET /api/eventos/{id}", h.conID(h.leer))
	ver("GET /api/eventos/{id}/imagenes/{imagen}", h.conID(h.imagen))
	ver("GET /api/eventos/{id}/revision", h.conID(h.revisar))
	ver("GET /api/eventos/{id}/hojas/{numero}", h.conID(h.hoja))
	ver("GET /api/eventos/{id}/pdf", h.conID(h.pdf))
	ver("GET /api/eventos/{id}/muestra", h.conID(h.muestra))
	gestionar("POST /api/eventos", h.crear)
	gestionar("PUT /api/eventos/{id}", h.conID(h.editar))
	mux.Handle("DELETE /api/eventos/{id}", mw.ConPermiso(authz.PermEventosEliminar)(h.conID(h.eliminar)))
	gestionar("POST /api/eventos/{id}/duplicar", h.conID(h.duplicar))
	gestionar("POST /api/eventos/{id}/archivar", h.conID(h.archivar(true)))
	gestionar("POST /api/eventos/{id}/restaurar", h.conID(h.archivar(false)))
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
			"Ya hay hojas generadas: no se pueden cambiar las tablas, las figuras, los números iguales ni el número inicial. Duplica el evento para hacerlo.")
	case errors.Is(err, ErrArchivado):
		httpx.Error(w, http.StatusConflict, "evento_archivado", "El evento está archivado. Restáuralo primero.")
	case errors.Is(err, ErrEnJuego):
		httpx.Error(w, http.StatusConflict, "partida_abierta", "Hay una jugada en curso. Ciérrala primero en el tablero.")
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
	if !httpx.DecodeJSONHasta(w, r, &in, MaxCuerpoEvento) {
		return
	}
	e, err := h.svc.Crear(r.Context(), h.actor(r), in)
	h.responder(w, r, http.StatusCreated, e, err)
}

func (h *Handler) editar(w http.ResponseWriter, r *http.Request, id int64) {
	var in Entrada
	if !httpx.DecodeJSONHasta(w, r, &in, MaxCuerpoEvento) {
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

func (h *Handler) imagen(w http.ResponseWriter, r *http.Request, id int64) {
	n, err := strconv.ParseInt(r.PathValue("imagen"), 10, 64)
	if err != nil || n < 1 {
		httpx.NoEncontrado(w)
		return
	}
	xs, err := h.svc.Archivos(r.Context(), id, n)
	if err == nil && len(xs) == 0 {
		err = ErrNoExiste
	}
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	// Sin caché: en un equipo compartido no debe verse después de cerrar la sesión.
	w.Header().Set("Content-Type", xs[0].Tipo)
	_, _ = w.Write(xs[0].Datos)
}

func (h *Handler) revisar(w http.ResponseWriter, r *http.Request, id int64) {
	v, err := h.svc.Revisar(r.Context(), id)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	httpx.JSON(w, http.StatusOK, v)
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
	soltar, ok := h.turnoDePDF(w, r)
	if !ok {
		return
	}
	defer soltar()
	hojas, err := h.svc.Hojas(r.Context(), id, desde, hasta)
	if err == nil && len(hojas) == 0 {
		err = ErrNoExiste
	}
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	h.enviarPDF(w, r, soltar, e, hojas, fmt.Sprintf("bingo-%d-hojas-%d-a-%d.pdf", id, hojas[0].Numero, hojas[len(hojas)-1].Numero))
}

func (h *Handler) muestra(w http.ResponseWriter, r *http.Request, id int64) {
	e, err := h.svc.Leer(r.Context(), id)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	soltar, ok := h.turnoDePDF(w, r)
	if !ok {
		return
	}
	defer soltar()
	hoja, err := Muestra(e)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	h.enviarPDF(w, r, soltar, e, []Hoja{hoja}, fmt.Sprintf("bingo-%d-muestra.pdf", id))
}

func (h *Handler) enviarPDF(w http.ResponseWriter, r *http.Request, soltar func(), e Evento, hojas []Hoja, nombre string) {
	archivos, err := h.svc.Archivos(r.Context(), e.ID, 0)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	d := hojapdf.Diseno{Titulo: e.Titulo, Subtitulo: e.Subtitulo, Organizador: e.Organizador, Lugar: e.Lugar,
		Fecha: e.Fecha, Hora: e.Hora, Valor: e.Valor, Nota: e.Nota, Centro: e.Centro, Premios: e.Premios, Color: e.Color,
		Encabezado: hojapdf.Encabezado(e.Encabezado)}
	for _, x := range archivos {
		d.Imagenes = append(d.Imagenes, hojapdf.Imagen{Datos: x.Datos, Lugar: x.Lugar, Tabla: x.Tabla, Tamano: x.Tamano})
	}
	paginas := make([]hojapdf.Hoja, len(hojas))
	for i, x := range hojas {
		paginas[i] = hojapdf.Hoja{Numero: x.Numero, Codigo: x.Codigo, Cartones: x.Cartones, QR: textoQR(h.cfg.PublicURL, e.ID, x)}
	}
	b, err := hojapdf.Generar(d, paginas)
	if err != nil {
		h.fallo(w, r, err)
		return
	}
	// Quien descarga despacio no ocupa el turno de los demás.
	soltar()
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
