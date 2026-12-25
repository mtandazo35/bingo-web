package registros

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/httpx"
)

// zona es la hora de Ecuador continental (UTC-5 todo el año): los días de los filtros son días de allí.
var zona = time.FixedZone("ECT", -5*60*60)

var (
	formaAccion = regexp.MustCompile(`^[a-z0-9_]{1,60}$`)
	tipos       = []string{"usuario", "rol", "evento", "actualizacion"}
	resultados  = []string{"ok", "fallidos", "salida", "sesion_revocada"}
)

// Handler expone las dos listas.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler construye el manejador.
func NewHandler(svc *Service, log *slog.Logger) *Handler { return &Handler{svc: svc, log: log} }

// Register registra las rutas. No hay ninguna para editar ni borrar registros.
func (h *Handler) Register(mux *http.ServeMux, mw auth.Middlewares) {
	ver := mw.ConPermiso(authz.PermAuditoriaVer)
	mux.Handle("GET /api/auditoria", ver(listar(h, h.svc.Auditoria)))
	mux.Handle("GET /api/accesos", ver(listar(h, h.svc.Accesos)))
}

func listar[T any](h *Handler, leer func(context.Context, auth.Principal, Filtros) (*dbx.Pagina[T], error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		f, campos := leerFiltros(r.URL.Query())
		if len(campos) > 0 {
			httpx.ErrorValidacion(w, campos)
			return
		}
		var quien auth.Principal
		if p, ok := auth.PrincipalDe(r.Context()); ok {
			quien = *p
		}
		pagina, err := leer(r.Context(), quien, f)
		switch {
		case errors.Is(err, ErrSinPermiso):
			httpx.SinPermiso(w)
		case err != nil:
			h.log.Error("fallo al leer registros", "error", err, "id", httpx.RequestIDFrom(r.Context()))
			httpx.ErrorInterno(w)
		default:
			httpx.JSON(w, http.StatusOK, pagina)
		}
	}
}

func leerFiltros(q url.Values) (Filtros, map[string]string) {
	campos := map[string]string{}
	f := Filtros{Texto: strings.TrimSpace(q.Get("q")), Accion: q.Get("accion"), Tipo: q.Get("tipo"), Resultado: q.Get("resultado")}
	f.Page, f.PageSize = dbx.LeerPaginacion(q, campos)
	if utf8.RuneCountInString(f.Texto) > dbx.QMaxCaracteres || !utf8.ValidString(f.Texto) || strings.ContainsRune(f.Texto, 0) {
		campos["q"] = "La búsqueda no es válida."
	}
	if f.Accion != "" && !formaAccion.MatchString(f.Accion) {
		campos["accion"] = "El valor no es válido."
	}
	if f.Tipo != "" && !slices.Contains(tipos, f.Tipo) {
		campos["tipo"] = "El valor no es válido."
	}
	if f.Resultado != "" && !slices.Contains(resultados, f.Resultado) {
		campos["resultado"] = "El valor no es válido."
	}
	dia := func(campo string) *time.Time {
		v := q.Get(campo)
		if v == "" {
			return nil
		}
		t, err := time.ParseInLocation(time.DateOnly, v, zona)
		if err != nil {
			campos[campo] = "La fecha no es válida."
			return nil
		}
		return &t
	}
	f.Desde, f.Hasta = dia("desde"), dia("hasta")
	if f.Hasta != nil {
		if f.Desde != nil && f.Hasta.Before(*f.Desde) {
			campos["hasta"] = "La fecha final no puede ser anterior a la inicial."
		}
		// El día final entra completo.
		fin := f.Hasta.AddDate(0, 0, 1)
		f.Hasta = &fin
	}
	return f, campos
}
