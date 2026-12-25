package auth

import (
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"bingo-web.local/api/internal/authz"
)

// autenticadorFalso devuelve siempre lo configurado; así los módulos prueban sus rutas protegidas sin depender de
// la implementación real de las sesiones.
type autenticadorFalso struct {
	p   *Principal
	err error
}

func (a autenticadorFalso) Autenticar(*http.Request) (*Principal, error) { return a.p, a.err }

func silencio() *slog.Logger { return slog.New(slog.NewTextHandler(io.Discard, nil)) }

func ok() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		p, _ := PrincipalDe(r.Context())
		w.WriteHeader(http.StatusOK)
		if p != nil {
			_, _ = w.Write([]byte(p.Correo))
		}
	})
}

func peticion(h http.Handler) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest("GET", "/api/x", nil))
	return rec
}

func TestRequireAuth(t *testing.T) {
	admin := &Principal{UsuarioID: 1, Correo: "ana@ejemplo.test", Rol: authz.RolAdministrador}

	rec := peticion(RequireAuth(autenticadorFalso{p: admin}, silencio())(ok()))
	if rec.Code != 200 || rec.Body.String() != "ana@ejemplo.test" {
		t.Errorf("con sesión debía pasar y llevar el principal: %d %q", rec.Code, rec.Body.String())
	}

	rec = peticion(RequireAuth(autenticadorFalso{err: ErrNoAutenticado}, silencio())(ok()))
	if rec.Code != 401 || !strings.Contains(rec.Body.String(), `"no_autenticado"`) {
		t.Errorf("sin sesión debía dar 401 no_autenticado: %d %s", rec.Code, rec.Body.String())
	}

	// ErrNoAutenticado envuelto también cuenta como "sin sesión".
	envuelto := errors.Join(errors.New("detalle"), ErrNoAutenticado)
	rec = peticion(RequireAuth(autenticadorFalso{err: envuelto}, silencio())(ok()))
	if rec.Code != 401 {
		t.Errorf("un ErrNoAutenticado envuelto debía dar 401, dio %d", rec.Code)
	}

	// Un fallo interno es un 500 que no filtra el detalle.
	interno := errors.New("conexión rota con db-interna.test:5432")
	rec = peticion(RequireAuth(autenticadorFalso{err: interno}, silencio())(ok()))
	if rec.Code != 500 || strings.Contains(rec.Body.String(), "db-interna") {
		t.Errorf("un fallo interno debía dar 500 sin detalles: %d %s", rec.Code, rec.Body.String())
	}

	// Un autenticador que devuelve (nil, nil) no debe dejar pasar.
	rec = peticion(RequireAuth(autenticadorFalso{}, silencio())(ok()))
	if rec.Code != 401 {
		t.Errorf("(nil, nil) debía tratarse como sin sesión: %d", rec.Code)
	}

	// Quien no tiene rol no entra.
	raro := &Principal{UsuarioID: 2, Correo: "x@ejemplo.test", Rol: 0}
	rec = peticion(RequireAuth(autenticadorFalso{p: raro}, silencio())(ok()))
	if rec.Code != 401 {
		t.Errorf("un usuario sin rol debía dar 401, dio %d", rec.Code)
	}
}

func TestRequirePermiso(t *testing.T) {
	casos := []struct {
		rol      authz.Rol
		esperado int
	}{
		{authz.RolAdministrador, 200},
		{authz.RolOperador, 403},
	}
	for _, c := range casos {
		mw := NewMiddlewares(autenticadorFalso{p: &Principal{UsuarioID: 1, Rol: c.rol}}, silencio())
		rec := peticion(mw.ConPermiso(authz.PermUsuariosGestionar)(ok()))
		if rec.Code != c.esperado {
			t.Errorf("rol %d con usuarios:gestionar: %d, esperado %d", c.rol, rec.Code, c.esperado)
		}
		if c.esperado == 403 && !strings.Contains(rec.Body.String(), `"sin_permiso"`) {
			t.Errorf("el 403 debía ser sin_permiso: %s", rec.Body.String())
		}
	}

	// Sin sesión, ConPermiso responde 401 (no 403): no revela que la ruta existe.
	mw := NewMiddlewares(autenticadorFalso{err: ErrNoAutenticado}, silencio())
	if rec := peticion(mw.ConPermiso(authz.PermUsuariosGestionar)(ok())); rec.Code != 401 {
		t.Errorf("sin sesión debía dar 401, dio %d", rec.Code)
	}

	// RequirePermiso suelto, sin RequireAuth delante, no debe dejar pasar.
	if rec := peticion(RequirePermiso(authz.PermAuditoriaVer)(ok())); rec.Code != 401 {
		t.Errorf("RequirePermiso sin principal debía dar 401, dio %d", rec.Code)
	}
}

func TestSinSesiones(t *testing.T) {
	mw := NewMiddlewares(SinSesiones{}, silencio())
	if rec := peticion(mw.Autenticado(ok())); rec.Code != 401 {
		t.Errorf("sin login toda ruta protegida debía dar 401, dio %d", rec.Code)
	}
}

func TestPrincipalMe(t *testing.T) {
	p := Principal{
		UsuarioID: 7, Nombre: "Ana", Apellido: "Pérez", Correo: "ana@ejemplo.test", Rol: authz.RolAdministrador,
		RolNombre: "Administrador",
	}
	m := p.Me()
	if m.ID != 7 || m.Rol != 1 || m.RolNombre != "Administrador" || m.Correo != "ana@ejemplo.test" {
		t.Errorf("Me mal formado: %+v", m)
	}
	esperados := []string{"auditoria:ver", "eventos:eliminar", "eventos:gestionar", "eventos:jugar", "eventos:ver", "sistema:actualizar", "usuarios:gestionar"}
	if !reflect.DeepEqual(m.Permisos, esperados) {
		t.Errorf("permisos inesperados: %v", m.Permisos)
	}
	// Para un rol sin permisos el JSON debe ser [] y no null.
	b, err := json.Marshal(Principal{Rol: authz.Rol(999)}.Me())
	if err != nil || !strings.Contains(string(b), `"permisos":[]`) {
		t.Errorf("Permisos debe serializarse como []: %s (%v)", b, err)
	}
}
