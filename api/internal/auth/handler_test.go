package auth

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func TestRutasLoginSesionYLogout(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	s := NewService(db, config.Config{})
	mux := http.NewServeMux()
	NewHandler(s, config.Config{}).Register(mux, NewMiddlewares(s, silencio()))
	cuerpo, err := json.Marshal(map[string]string{"correo": u.Correo, "clave": u.Clave})
	if err != nil {
		t.Fatal(err)
	}
	r := httptest.NewRequest(http.MethodPost, "/api/auth/login", strings.NewReader(string(cuerpo)))
	r.Header.Set("Content-Type", "application/json")
	r.RemoteAddr = "192.0.2.1:1234"
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK || strings.Contains(w.Body.String(), "clave") {
		t.Fatalf("login: %d %s", w.Code, w.Body.String())
	}
	var loginRespuesta respuestaUsuario
	if err := json.Unmarshal(w.Body.Bytes(), &loginRespuesta); err != nil {
		t.Fatal(err)
	}
	cookies := w.Result().Cookies()
	if len(cookies) != 1 || cookies[0].Name != NombreCookie || !cookies[0].HttpOnly {
		t.Fatalf("cookie: %+v", cookies)
	}
	var acceso, sesiones int
	if err := db.QueryRow("SELECT COUNT(*) FROM accesos WHERE resultado = 'ok'").Scan(&acceso); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow("SELECT COUNT(*) FROM sesiones WHERE revocada_en IS NULL").Scan(&sesiones); err != nil {
		t.Fatal(err)
	}
	if acceso != 1 || sesiones != 1 {
		t.Fatalf("accesos %d, sesiones %d", acceso, sesiones)
	}
	r = httptest.NewRequest(http.MethodGet, "/api/auth/me", nil)
	r.AddCookie(cookies[0])
	w = httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), u.Correo) {
		t.Fatalf("me: %d %s", w.Code, w.Body.String())
	}
	var meRespuesta respuestaUsuario
	if err := json.Unmarshal(w.Body.Bytes(), &meRespuesta); err != nil {
		t.Fatal(err)
	}
	if loginRespuesta.Usuario.ID != u.ID || meRespuesta.Usuario.ID != loginRespuesta.Usuario.ID ||
		meRespuesta.Usuario.Correo != loginRespuesta.Usuario.Correo {
		t.Fatalf("usuarios distintos: %+v, %+v", loginRespuesta.Usuario, meRespuesta.Usuario)
	}
	r = httptest.NewRequest(http.MethodPost, "/api/auth/logout", nil)
	r.AddCookie(cookies[0])
	w = httptest.NewRecorder()
	mux.ServeHTTP(w, r)
	if w.Code != http.StatusNoContent || len(w.Result().Cookies()) != 1 || w.Result().Cookies()[0].MaxAge >= 0 {
		t.Fatalf("logout: %d %+v", w.Code, w.Result().Cookies())
	}
	if err := db.QueryRow("SELECT COUNT(*) FROM sesiones WHERE revocada_en IS NULL").Scan(&sesiones); err != nil {
		t.Fatal(err)
	}
	if sesiones != 0 {
		t.Fatal("la sesión no fue revocada")
	}
}
