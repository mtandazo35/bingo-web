package httpx

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"testing"
)

func silencio() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func cuerpoError(t *testing.T, rec *httptest.ResponseRecorder) CuerpoError {
	t.Helper()
	var r respuestaError
	if err := json.Unmarshal(rec.Body.Bytes(), &r); err != nil {
		t.Fatalf("el cuerpo no es el JSON de error del contrato: %v\n%s", err, rec.Body.String())
	}
	return r.Error
}

func TestError_FormatoDelContrato(t *testing.T) {
	rec := httptest.NewRecorder()
	Error(rec, 409, "correo_duplicado", "Ese correo ya existe.")
	if rec.Code != 409 || !strings.HasPrefix(rec.Header().Get("Content-Type"), "application/json") {
		t.Fatalf("estado o tipo incorrectos: %d %q", rec.Code, rec.Header().Get("Content-Type"))
	}
	e := cuerpoError(t, rec)
	if e.Codigo != "correo_duplicado" || e.Mensaje != "Ese correo ya existe." || e.Campos != nil {
		t.Errorf("error inesperado: %+v", e)
	}
	// Los campos opcionales no deben aparecer si están vacíos.
	if strings.Contains(rec.Body.String(), "campos") || strings.Contains(rec.Body.String(), "reintentar") {
		t.Errorf("no debían aparecer campos opcionales vacíos: %s", rec.Body.String())
	}
}

func TestErrorValidacionYReintento(t *testing.T) {
	rec := httptest.NewRecorder()
	ErrorValidacion(rec, map[string]string{"correo": "El correo no es válido."})
	e := cuerpoError(t, rec)
	if rec.Code != 422 || e.Codigo != "validacion" || e.Campos["correo"] == "" {
		t.Errorf("validación mal formada: %d %+v", rec.Code, e)
	}

	rec = httptest.NewRecorder()
	ErrorReintento(rec, "demasiados_intentos", "Espera.", 90)
	e = cuerpoError(t, rec)
	if rec.Code != 429 || rec.Header().Get("Retry-After") != "90" || e.ReintentarEnSegundos == nil || *e.ReintentarEnSegundos != 90 {
		t.Errorf("429 mal formado: %d %q %+v", rec.Code, rec.Header().Get("Retry-After"), e)
	}
	rec = httptest.NewRecorder()
	ErrorReintento(rec, "x", "y", 0)
	if rec.Header().Get("Retry-After") != "1" {
		t.Error("Retry-After debe ser al menos 1")
	}
}

func TestJSON_204SinCuerpo(t *testing.T) {
	rec := httptest.NewRecorder()
	JSON(rec, http.StatusNoContent, map[string]string{"no": "debe salir"})
	if rec.Code != 204 || rec.Body.Len() != 0 {
		t.Errorf("un 204 no lleva cuerpo: %d %q", rec.Code, rec.Body.String())
	}
}

func decodificar(t *testing.T, ct, cuerpo string) (bool, *httptest.ResponseRecorder, struct{ A string }) {
	t.Helper()
	var dst struct{ A string }
	req := httptest.NewRequest("POST", "/x", strings.NewReader(cuerpo))
	if ct != "" {
		req.Header.Set("Content-Type", ct)
	}
	rec := httptest.NewRecorder()
	ok := DecodeJSON(rec, req, &dst)
	return ok, rec, dst
}

func TestDecodeJSON(t *testing.T) {
	if ok, _, dst := decodificar(t, "application/json; charset=utf-8", `{"A":"hola"}`); !ok || dst.A != "hola" {
		t.Errorf("un JSON correcto debía decodificarse: ok=%v dst=%+v", ok, dst)
	}
	malos := map[string][2]string{
		"sin content-type":     {"", `{"A":"x"}`},
		"content-type de form": {"application/x-www-form-urlencoded", `A=x`},
		"json roto":            {"application/json", `{"A":`},
		"campo desconocido":    {"application/json", `{"A":"x","B":1}`},
		"dos valores":          {"application/json", `{"A":"x"}{"A":"y"}`},
		"basura al final":      {"application/json", `{"A":"x"} basura`},
		"tipo equivocado":      {"application/json", `{"A":5}`},
	}
	for nombre, c := range malos {
		ok, rec, _ := decodificar(t, c[0], c[1])
		if ok || rec.Code != 400 || cuerpoError(t, rec).Codigo != "solicitud_invalida" {
			t.Errorf("%s: debía dar 400 solicitud_invalida, dio ok=%v código=%d", nombre, ok, rec.Code)
		}
	}
	grande := `{"A":"` + strings.Repeat("a", MaxCuerpo) + `"}`
	if ok, rec, _ := decodificar(t, "application/json", grande); ok || rec.Code != 400 {
		t.Errorf("un cuerpo de más de 1 MiB debía rechazarse (ok=%v código=%d)", ok, rec.Code)
	}
}

func TestRequerirCSRF(t *testing.T) {
	h := RequerirCSRF()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) }))
	casos := []struct {
		metodo, cabecera string
		esperado         int
	}{
		{"GET", "", 204}, {"HEAD", "", 204}, {"OPTIONS", "", 204},
		{"POST", "", 403}, {"PUT", "", 403}, {"DELETE", "", 403}, {"PATCH", "", 403},
		{"POST", "otra-cosa", 403},
		{"POST", "bingo-web", 204}, {"DELETE", "bingo-web", 204},
	}
	for _, c := range casos {
		req := httptest.NewRequest(c.metodo, "/api/x", nil)
		if c.cabecera != "" {
			req.Header.Set("X-Requested-With", c.cabecera)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		if rec.Code != c.esperado {
			t.Errorf("%s con cabecera %q: %d, esperado %d", c.metodo, c.cabecera, rec.Code, c.esperado)
		}
		if c.esperado == 403 && cuerpoError(t, rec).Codigo != "csrf" {
			t.Errorf("%s: el 403 debía ser `csrf`", c.metodo)
		}
	}
}

func TestErroresJSON_404Y405ComoJSON(t *testing.T) {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/ok", func(w http.ResponseWriter, r *http.Request) { JSON(w, 200, map[string]bool{"ok": true}) })
	mux.HandleFunc("GET /api/propio404", func(w http.ResponseWriter, r *http.Request) { NoEncontrado(w) })
	h := Chain(mux, ErroresJSON())

	// Ruta inexistente: el mux responde 404 de texto plano -> debe salir JSON.
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/no-existe", nil))
	if rec.Code != 404 || cuerpoError(t, rec).Codigo != "no_encontrado" {
		t.Errorf("404 del mux no convertido: %d %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "page not found") {
		t.Error("quedó el texto plano del mux dentro del cuerpo")
	}

	// Método no permitido en una ruta que existe.
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("POST", "/api/ok", nil))
	e := cuerpoError(t, rec)
	if rec.Code != 405 || e.Codigo != "metodo_no_permitido" || rec.Header().Get("Allow") == "" {
		t.Errorf("405 mal convertido: %d %+v Allow=%q", rec.Code, e, rec.Header().Get("Allow"))
	}

	// Los JSON propios no se tocan, y las respuestas normales pasan intactas.
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/propio404", nil))
	if rec.Code != 404 || cuerpoError(t, rec).Codigo != "no_encontrado" {
		t.Errorf("un 404 JSON propio debía quedar igual: %d %s", rec.Code, rec.Body.String())
	}
	rec = httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/ok", nil))
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"ok":true`) {
		t.Errorf("una respuesta normal debía pasar: %d %s", rec.Code, rec.Body.String())
	}
}

func TestRecover_PanicDa500SinDetalles(t *testing.T) {
	h := Chain(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { panic("secreto-interno-123") }),
		RequestID(), Recover(silencio()))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/x", nil))
	if rec.Code != 500 || cuerpoError(t, rec).Codigo != "error_interno" {
		t.Fatalf("un panic debía dar 500 error_interno: %d %s", rec.Code, rec.Body.String())
	}
	if strings.Contains(rec.Body.String(), "secreto-interno-123") {
		t.Error("el detalle del panic no debe llegar al cliente")
	}
}

func TestCabecerasSeguridad(t *testing.T) {
	h := CabecerasSeguridad()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	for k, v := range map[string]string{
		"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
		"Referrer-Policy": "no-referrer", "Cache-Control": "no-store",
	} {
		if rec.Header().Get(k) != v {
			t.Errorf("falta %s: %q", k, v)
		}
	}
	if !strings.Contains(rec.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
		t.Error("falta la CSP")
	}
}

func TestRequestID(t *testing.T) {
	var visto string
	h := RequestID()(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { visto = RequestIDFrom(r.Context()) }))

	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/", nil))
	if len(visto) != 16 || rec.Header().Get("X-Request-ID") != visto {
		t.Errorf("debía generar un id de 16 hex y devolverlo: %q / %q", visto, rec.Header().Get("X-Request-ID"))
	}

	req := httptest.NewRequest("GET", "/", nil)
	req.Header.Set("X-Request-ID", "abc-12345678")
	h.ServeHTTP(httptest.NewRecorder(), req)
	if visto != "abc-12345678" {
		t.Errorf("debía respetar un id de entrada razonable: %q", visto)
	}

	req = httptest.NewRequest("GET", "/", nil)
	req.Header.Set("X-Request-ID", "<script>alert(1)</script>")
	h.ServeHTTP(httptest.NewRecorder(), req)
	if strings.Contains(visto, "<") {
		t.Errorf("un id de entrada no seguro debía descartarse: %q", visto)
	}
}

func TestClientIP(t *testing.T) {
	confiables := []netip.Prefix{netip.MustParsePrefix("10.0.0.0/8")}
	casos := []struct {
		desc, remota, xff, esperado string
	}{
		{"sin proxy: la de la conexión", "192.0.2.10:5555", "", "192.0.2.10"},
		{"sin proxy: X-Forwarded-For se IGNORA (lo puede escribir cualquiera)", "192.0.2.10:5555", "203.0.113.9", "192.0.2.10"},
		{"proxy de confianza: se usa el XFF", "10.1.2.3:4000", "203.0.113.9", "203.0.113.9"},
		{"proxy: gana la última no confiable, no la que escribió el cliente", "10.1.2.3:4000", "198.51.100.1, 203.0.113.9", "203.0.113.9"},
		{"cadena de proxies de confianza", "10.1.2.3:4000", "203.0.113.9, 10.9.9.9", "203.0.113.9"},
		{"XFF vacío tras proxy: la remota", "10.1.2.3:4000", "", "10.1.2.3"},
		{"XFF basura: la remota", "10.1.2.3:4000", "no-es-ip", "10.1.2.3"},
		{"IPv6", "[2001:db8::1]:80", "", "2001:db8::1"},
		{"IPv4 mapeada en IPv6", "[::ffff:192.0.2.10]:80", "", "192.0.2.10"},
	}
	for _, c := range casos {
		req := httptest.NewRequest("GET", "/", nil)
		req.RemoteAddr = c.remota
		if c.xff != "" {
			req.Header.Set("X-Forwarded-For", c.xff)
		}
		if got := ClientIP(req, confiables); got != c.esperado {
			t.Errorf("%s: %q, esperado %q", c.desc, got, c.esperado)
		}
	}
}

func TestLog_NoRegistraSecretos(t *testing.T) {
	var buf strings.Builder
	log := slog.New(slog.NewTextHandler(&buf, nil))
	h := Chain(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(201) }), RequestID(), Log(log, nil))
	req := httptest.NewRequest("POST", "/api/auth/login?token=SECRETO-EN-URL", strings.NewReader(`{"clave":"SECRETO-EN-CUERPO"}`))
	req.Header.Set("Cookie", "bingo_web_sid=SECRETO-EN-COOKIE")
	h.ServeHTTP(httptest.NewRecorder(), req)
	salida := buf.String()
	if !strings.Contains(salida, "estado=201") || !strings.Contains(salida, "/api/auth/login") {
		t.Errorf("el log debía registrar método, ruta y estado: %s", salida)
	}
	for _, secreto := range []string{"SECRETO-EN-URL", "SECRETO-EN-CUERPO", "SECRETO-EN-COOKIE"} {
		if strings.Contains(salida, secreto) {
			t.Errorf("el log contiene un secreto (%s): %s", secreto, salida)
		}
	}
}
