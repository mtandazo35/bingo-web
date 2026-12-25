package auth

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func muxLoginU3c(s *Service, cfg config.Config, log *slog.Logger) *http.ServeMux {
	mux := http.NewServeMux()
	NewHandler(s, cfg).ConLogger(log).Register(mux, NewMiddlewares(s, log))
	return mux
}

func solicitudLoginU3c(mux *http.ServeMux, cuerpo, ip string, cookie *http.Cookie) *httptest.ResponseRecorder {
	r := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(cuerpo))
	r.Header.Set("Content-Type", "application/json")
	r.RemoteAddr = ip + ":1234"
	if cookie != nil {
		r.AddCookie(cookie)
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	return w
}

func cuerpoLoginU3c(t *testing.T, correo, clave string) string {
	t.Helper()
	b, err := json.Marshal(map[string]string{"correo": correo, "clave": clave})
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func TestLoginCredencialesIndistinguiblesU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	activo := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	inactivo := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Inactivo: true})
	s := NewService(db, config.Config{})
	var verificaciones atomic.Int64
	verificar := s.verificar
	s.verificar = func(hash, raw string) bool {
		verificaciones.Add(1)
		return verificar(hash, raw)
	}
	mux := muxLoginU3c(s, config.Config{}, silencio())
	casos := []struct{ correo, clave string }{
		{"ausente@ejemplo.test", activo.Clave},
		{activo.Correo, "clave-incorrecta"},
		{inactivo.Correo, inactivo.Clave},
	}
	var cuerpoEsperado string
	for i, caso := range casos {
		antes := verificaciones.Load()
		w := solicitudLoginU3c(mux, cuerpoLoginU3c(t, caso.correo, caso.clave), "192.0.2.1", nil)
		if w.Code != http.StatusUnauthorized || verificaciones.Load()-antes != 1 {
			t.Fatalf("caso %d: estado %d, verificaciones %d", i, w.Code, verificaciones.Load()-antes)
		}
		if i == 0 {
			cuerpoEsperado = w.Body.String()
		} else if w.Body.String() != cuerpoEsperado {
			t.Fatalf("caso %d: cuerpo diferente: %q; esperado %q", i, w.Body.String(), cuerpoEsperado)
		}
	}
}

func TestLoginRotaSesionU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	id, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
	s := NewService(db, config.Config{})
	mux := muxLoginU3c(s, config.Config{}, silencio())
	w := solicitudLoginU3c(mux, cuerpoLoginU3c(t, u.Correo, u.Clave), "192.0.2.1",
		&http.Cookie{Name: NombreCookie, Value: token})
	if w.Code != http.StatusOK {
		t.Fatalf("login: %d %s", w.Code, w.Body.String())
	}
	var revocada sql.NullTime
	if err := db.QueryRow("SELECT revocada_en FROM sesiones WHERE id = $1", id).Scan(&revocada); err != nil {
		t.Fatal(err)
	}
	if !revocada.Valid {
		t.Fatal("la sesión anterior no fue revocada")
	}
}

func TestLogoutSinCookieOConBasuraU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	s := NewService(db, config.Config{})
	mux := muxLoginU3c(s, config.Config{}, silencio())
	for _, token := range []string{"", "basura"} {
		r := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
		if token != "" {
			r.AddCookie(&http.Cookie{Name: NombreCookie, Value: token})
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		cookies := w.Result().Cookies()
		if w.Code != http.StatusNoContent || len(cookies) != 1 || cookies[0].MaxAge >= 0 {
			t.Fatalf("logout %q: %d, cookies %+v", token, w.Code, cookies)
		}
	}
}

func TestLoginValidacionU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	s := NewService(db, config.Config{})
	mux := muxLoginU3c(s, config.Config{}, silencio())
	casos := []struct {
		cuerpo string
		estado int
		campo  string
	}{
		{`{"correo":"a@ejemplo.test","clave":"x","otro":1}`, http.StatusBadRequest, ""},
		{`{"correo":"","clave":"x"}`, http.StatusUnprocessableEntity, "correo"},
		{`{"correo":"a@ejemplo.test","clave":""}`, http.StatusUnprocessableEntity, "clave"},
	}
	for _, caso := range casos {
		w := solicitudLoginU3c(mux, caso.cuerpo, "192.0.2.1", nil)
		if w.Code != caso.estado {
			t.Fatalf("%s: estado %d, cuerpo %s", caso.cuerpo, w.Code, w.Body.String())
		}
		if caso.campo != "" {
			var respuesta struct {
				Error struct {
					Campos map[string]string `json:"campos"`
				} `json:"error"`
			}
			if err := json.Unmarshal(w.Body.Bytes(), &respuesta); err != nil {
				t.Fatal(err)
			}
			if respuesta.Error.Campos[caso.campo] == "" {
				t.Fatalf("falta el campo %s: %s", caso.campo, w.Body.String())
			}
		}
	}
}

func TestLoginLimitePorParU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	cfg := config.Config{LoginMaxFallosCorreoIP: 3}
	s := NewService(db, cfg)
	mux := muxLoginU3c(s, cfg, silencio())
	mal := cuerpoLoginU3c(t, u.Correo, "incorrecta")
	for i := 0; i < 3; i++ {
		w := solicitudLoginU3c(mux, mal, "192.0.2.1", nil)
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("intento %d: %d %s", i+1, w.Code, w.Body.String())
		}
	}
	w := solicitudLoginU3c(mux, mal, "192.0.2.1", nil)
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Retry-After") == "" ||
		!strings.Contains(w.Body.String(), `"reintentar_en_segundos"`) {
		t.Fatalf("bloqueo: %d %v %s", w.Code, w.Header(), w.Body.String())
	}
	w = solicitudLoginU3c(mux, cuerpoLoginU3c(t, u.Correo, u.Clave), "192.0.2.2", nil)
	if w.Code != http.StatusOK {
		t.Fatalf("otra IP: %d %s", w.Code, w.Body.String())
	}
}

func TestLoginRafagaU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	cfg := config.Config{LoginMaxFallosCorreoIP: 10, LoginMaxFallosIP: 100, LoginMaxFallosCorreo: 100}
	s := NewService(db, cfg)
	var verificaciones atomic.Int64
	verificar := s.verificar
	s.verificar = func(hash, raw string) bool {
		verificaciones.Add(1)
		return verificar(hash, raw)
	}
	mux := muxLoginU3c(s, cfg, silencio())
	cuerpo := cuerpoLoginU3c(t, u.Correo, "incorrecta")
	inicio := make(chan struct{})
	respuestas := make(chan int, 30)
	var grupo sync.WaitGroup
	for i := 0; i < 30; i++ {
		grupo.Add(1)
		go func() {
			defer grupo.Done()
			<-inicio
			w := solicitudLoginU3c(mux, cuerpo, "192.0.2.1", nil)
			respuestas <- w.Code
		}()
	}
	close(inicio)
	grupo.Wait()
	close(respuestas)
	var evaluados int64
	for estado := range respuestas {
		switch estado {
		case http.StatusUnauthorized:
			evaluados++
		case http.StatusTooManyRequests:
		default:
			t.Errorf("estado inesperado: %d", estado)
		}
	}
	if verificaciones.Load() > 10 || verificaciones.Load() != evaluados {
		t.Fatalf("verificaciones %d, respuestas 401 %d", verificaciones.Load(), evaluados)
	}
}

func TestLoginColaLlenaU3c(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	s := NewService(db, config.Config{})
	s.factorCola = 0
	for i := 0; i < cap(s.bcryptSem); i++ {
		s.bcryptSem <- struct{}{}
	}
	mux := muxLoginU3c(s, config.Config{}, silencio())
	w := solicitudLoginU3c(mux, cuerpoLoginU3c(t, u.Correo, u.Clave), "192.0.2.1", nil)
	if w.Code != http.StatusServiceUnavailable || w.Header().Get("Retry-After") == "" ||
		!strings.Contains(w.Body.String(), "servidor_ocupado") {
		t.Fatalf("cola llena: %d %v %s", w.Code, w.Header(), w.Body.String())
	}
	var accesos int
	if err := db.QueryRow("SELECT COUNT(*) FROM accesos").Scan(&accesos); err != nil {
		t.Fatal(err)
	}
	if accesos != 0 {
		t.Fatalf("se registraron %d accesos", accesos)
	}
}

func TestLoginYMeNoExponenHashU3c(t *testing.T) {
	const centinela = "CENTINELA-NO-DEBE-SALIR"
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	_, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
	var registro bytes.Buffer
	log := slog.New(slog.NewTextHandler(&registro, nil))
	s := NewService(db, config.Config{}).ConLogger(log)
	mux := muxLoginU3c(s, config.Config{}, log)
	w := solicitudLoginU3c(mux, cuerpoLoginU3c(t, u.Correo, u.Clave), "192.0.2.1", nil)
	if w.Code != http.StatusOK || strings.Contains(w.Body.String(), centinela) {
		t.Fatalf("login correcto: %d %s", w.Code, w.Body.String())
	}
	if _, err := db.Exec("UPDATE usuarios SET clave_hash = $1 WHERE id = $2", centinela, u.ID); err != nil {
		t.Fatal(err)
	}
	w = solicitudLoginU3c(mux, cuerpoLoginU3c(t, u.Correo, u.Clave), "192.0.2.1", nil)
	if w.Code != http.StatusUnauthorized || strings.Contains(w.Body.String(), centinela) {
		t.Fatalf("login: %d %s", w.Code, w.Body.String())
	}
	r := httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	r.AddCookie(&http.Cookie{Name: NombreCookie, Value: token})
	w = httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK || strings.Contains(w.Body.String(), centinela) {
		t.Fatalf("me: %d %s", w.Code, w.Body.String())
	}
	if strings.Contains(registro.String(), centinela) {
		t.Fatal("el log contiene el hash")
	}
}

// Si la base no responde, el cierre no se da por hecho: la sesión sigue viva y la cookie se conserva.
func TestLogoutQueFallaLoDice(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	_, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
	mux := muxLoginU3c(NewService(db, config.Config{}), config.Config{}, silencio())
	if _, err := db.Exec("ALTER TABLE accesos RENAME TO accesos_rota"); err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	r.AddCookie(&http.Cookie{Name: NombreCookie, Value: token})
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusInternalServerError || len(w.Result().Cookies()) != 0 {
		t.Fatalf("logout con la base rota: %d %+v", w.Code, w.Result().Cookies())
	}
}
