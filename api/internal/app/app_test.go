package app

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

type autenticadorFalso struct{}

func (autenticadorFalso) Autenticar(*http.Request) (*auth.Principal, error) {
	return &auth.Principal{Rol: authz.RolAdministrador}, nil
}

type moduloFalso struct{}

func (moduloFalso) Register(mux *http.ServeMux, mw auth.Middlewares) {
	ok := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusOK)
	})
	mux.Handle("GET /api/falso/abierto", ok)
	mux.Handle("GET /api/falso/protegido", mw.Autenticado(ok))
	mux.Handle("POST /api/falso/cambiar", mw.Autenticado(ok))
}

func responder(h http.Handler, metodo, ruta string, csrf bool) *httptest.ResponseRecorder {
	req := httptest.NewRequest(metodo, ruta, nil)
	if csrf {
		req.Header.Set("X-Requested-With", "bingo-web")
	}
	respuesta := httptest.NewRecorder()
	h.ServeHTTP(respuesta, req)
	return respuesta
}

func comprobarError(t *testing.T, respuesta *httptest.ResponseRecorder, estado int, codigo string) {
	t.Helper()
	if respuesta.Code != estado {
		t.Fatalf("estado = %d, se esperaba %d", respuesta.Code, estado)
	}
	if !strings.HasPrefix(respuesta.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("Content-Type = %q", respuesta.Header().Get("Content-Type"))
	}
	var cuerpo struct {
		Error struct {
			Codigo string `json:"codigo"`
		} `json:"error"`
	}
	if err := json.Unmarshal(respuesta.Body.Bytes(), &cuerpo); err != nil {
		t.Fatal(err)
	}
	if codigo != "" && cuerpo.Error.Codigo != codigo {
		t.Fatalf("código = %q, se esperaba %q", cuerpo.Error.Codigo, codigo)
	}
}

func TestSaludYRutasComunes(t *testing.T) {
	db := testsupport.NuevaBD(t)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	h := Nueva(db, config.Config{}, log, auth.SinSesiones{}).Handler

	// 1 y 7: salud, identificador y cabeceras de seguridad.
	r := responder(h, http.MethodGet, "/healthz", false)
	if r.Code != http.StatusOK || !strings.HasPrefix(r.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("salud: estado = %d, Content-Type = %q", r.Code, r.Header().Get("Content-Type"))
	}
	if strings.TrimSpace(r.Body.String()) != `{"estado":"ok"}` || r.Header().Get("X-Request-ID") == "" {
		t.Fatalf("salud: cuerpo = %q, X-Request-ID = %q", r.Body.String(), r.Header().Get("X-Request-ID"))
	}
	if r.Header().Get("X-Content-Type-Options") != "nosniff" || r.Header().Get("Cache-Control") != "no-store" {
		t.Fatalf("cabeceras de seguridad = %v", r.Header())
	}
	// 3 y 4: ruta desconocida y método no admitido.
	comprobarError(t, responder(h, http.MethodGet, "/api/no-existe", false), http.StatusNotFound, "no_encontrado")
	comprobarError(t, responder(h, http.MethodPost, "/healthz", true), http.StatusMethodNotAllowed, "")
	// 2: base cerrada.
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	comprobarError(t, responder(h, http.MethodGet, "/healthz", false),
		http.StatusServiceUnavailable, "base_no_disponible")
}

func TestModuloYCSRF(t *testing.T) {
	db := testsupport.NuevaBD(t)
	log := slog.New(slog.NewTextHandler(io.Discard, nil))
	sinSesion := Nueva(db, config.Config{}, log, auth.SinSesiones{}, moduloFalso{}).Handler
	conSesion := Nueva(db, config.Config{}, log, autenticadorFalso{}, moduloFalso{}).Handler
	casos := []struct {
		h      http.Handler
		metodo string
		ruta   string
		csrf   bool
		estado int
	}{
		{sinSesion, http.MethodGet, "/api/falso/abierto", false, http.StatusOK},
		{sinSesion, http.MethodGet, "/api/falso/protegido", false, http.StatusUnauthorized},
		{conSesion, http.MethodGet, "/api/falso/protegido", false, http.StatusOK},
		{conSesion, http.MethodPost, "/api/falso/cambiar", false, http.StatusForbidden},
		{conSesion, http.MethodPost, "/api/falso/cambiar", true, http.StatusOK},
	}
	// 5 y 6: registro del módulo, autenticación y protección CSRF.
	for _, caso := range casos {
		r := responder(caso.h, caso.metodo, caso.ruta, caso.csrf)
		if r.Code != caso.estado {
			t.Errorf("%s %s (CSRF %t): estado = %d, se esperaba %d", caso.metodo, caso.ruta,
				caso.csrf, r.Code, caso.estado)
		}
	}
}
