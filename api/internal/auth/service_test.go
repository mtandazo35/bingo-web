package auth

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func peticionSesion(token string) *http.Request {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	if token != "" {
		r.AddCookie(&http.Cookie{Name: NombreCookie, Value: token})
	}
	return r
}

func ejecutarSesion(t *testing.T, db *sql.DB, consulta string, args ...any) {
	t.Helper()
	if _, err := db.Exec(consulta, args...); err != nil {
		t.Fatal(err)
	}
}

func exigirNoAutenticado(t *testing.T, s *Service, token string) {
	t.Helper()
	if _, err := s.Autenticar(peticionSesion(token)); !errors.Is(err, ErrNoAutenticado) {
		t.Fatalf("se esperaba ErrNoAutenticado: %v", err)
	}
}

func TestAutenticacionSesion(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{})
	s.ahora = func() time.Time { return ahora }
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Nombre: "Ana", Apellido: "Pérez"})
	id, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{
		UsuarioID: u.ID, CreadaEn: ahora, UltimoUso: ahora, ExpiraEn: ahora.Add(time.Hour),
	})
	exigirNoAutenticado(t, s, "")
	exigirNoAutenticado(t, s, "basura")
	desconocido, _, err := nuevoToken()
	if err != nil {
		t.Fatal(err)
	}
	exigirNoAutenticado(t, s, desconocido)
	p, err := s.Autenticar(peticionSesion(token))
	if err != nil || p.UsuarioID != u.ID || p.Correo != u.Correo || p.Nombre != "Ana" ||
		p.Apellido != "Pérez" || p.Rol != authz.RolOperador || p.SesionID != id {
		t.Fatalf("principal incorrecto: %+v, %v", p, err)
	}
	ejecutarSesion(t, db, "UPDATE usuarios SET rol = $1 WHERE id = $2", 1, u.ID)
	p, err = s.Autenticar(peticionSesion(token))
	if err != nil || p.Rol != authz.RolAdministrador {
		t.Fatalf("rol no actualizado: %+v, %v", p, err)
	}
	// Los permisos del rol se leen en cada petición, no al entrar.
	ejecutarSesion(t, db, "UPDATE usuarios SET rol = $1 WHERE id = $2", 2, u.ID)
	ejecutarSesion(t, db, "UPDATE roles SET permisos = '{auditoria:ver}' WHERE id = $1", 2)
	p, err = s.Autenticar(peticionSesion(token))
	if err != nil || !p.Tiene(authz.PermAuditoriaVer) || p.Tiene(authz.PermEventosVer) || p.RolNombre != "Operador" {
		t.Fatalf("permisos no actualizados: %+v, %v", p, err)
	}
	ejecutarSesion(t, db, "UPDATE usuarios SET rol = $1, activo = false WHERE id = $2", 1, u.ID)
	exigirNoAutenticado(t, s, token)
	if err := s.RevocarSesionesDeUsuario(context.Background(), u.ID, 0, MotivoClaveFijada); err != nil {
		t.Fatal(err)
	}
	ejecutarSesion(t, db, "UPDATE usuarios SET activo = true WHERE id = $1", u.ID)
	exigirNoAutenticado(t, s, token)
}

func TestCaducidadYUltimoUsoSesion(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{})
	s.ahora = func() time.Time { return ahora }
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	for _, caso := range []struct {
		nombre   string
		ultimo   time.Time
		expira   time.Time
		revocada bool
		valida   bool
		querido  time.Time
	}{
		{"revocada", ahora, ahora.Add(time.Hour), true, false, ahora},
		{"vencida", ahora, ahora, false, false, ahora},
		{"inactiva", ahora.Add(-9 * time.Hour), ahora.Add(time.Hour), false, false, ahora},
		{"actualizar", ahora.Add(-2 * time.Minute), ahora.Add(time.Hour), false, true, ahora},
		{"conservar", ahora.Add(-30 * time.Second), ahora.Add(time.Hour), false, true,
			ahora.Add(-30 * time.Second)},
	} {
		t.Run(caso.nombre, func(t *testing.T) {
			id, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{
				UsuarioID: u.ID, CreadaEn: ahora.Add(-10 * time.Hour), UltimoUso: caso.ultimo,
				ExpiraEn: caso.expira, Revocada: caso.revocada,
			})
			if !caso.valida {
				exigirNoAutenticado(t, s, token)
				return
			}
			if _, err := s.Autenticar(peticionSesion(token)); err != nil {
				t.Fatal(err)
			}
			var uso time.Time
			if err := db.QueryRow("SELECT ultimo_uso FROM sesiones WHERE id = $1", id).Scan(&uso); err != nil {
				t.Fatal(err)
			}
			if !uso.UTC().Equal(caso.querido) {
				t.Fatalf("último uso: %v; esperado %v", uso, caso.querido)
			}
		})
	}
}

func TestRevocarYCrearSesion(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{})
	s.ahora = func() time.Time { return ahora }
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	otro := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	semilla := testsupport.SesionSemilla{UsuarioID: u.ID, CreadaEn: ahora, ExpiraEn: ahora.Add(time.Hour)}
	_, primero := testsupport.CrearSesion(t, db, semilla)
	excepto, segundo := testsupport.CrearSesion(t, db, semilla)
	semilla.UsuarioID = otro.ID
	_, tercero := testsupport.CrearSesion(t, db, semilla)
	ctx := context.Background()
	if err := s.RevocarSesionesDeUsuario(ctx, u.ID, excepto, MotivoClaveCambiada); err != nil {
		t.Fatal(err)
	}
	exigirNoAutenticado(t, s, primero)
	for _, token := range []string{segundo, tercero} {
		if _, err := s.Autenticar(peticionSesion(token)); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.Logout(ctx, tercero); err != nil {
		t.Fatal(err)
	}
	if err := s.Logout(ctx, "basura"); err != nil {
		t.Fatal(err)
	}
	exigirNoAutenticado(t, s, tercero)
	if _, err := s.Autenticar(peticionSesion(segundo)); err != nil {
		t.Fatal(err)
	}
	if err := s.RevocarSesionesDeUsuario(ctx, u.ID, 0, MotivoClaveFijada); err != nil {
		t.Fatal(err)
	}
	exigirNoAutenticado(t, s, segundo)
	token, err := s.crearSesion(ctx, db, u.ID, strings.Repeat("i", 50), strings.Repeat("ñ", 300))
	if err != nil || len(token) != 43 {
		t.Fatalf("crear sesión: %v", err)
	}
	var hash, ip, agente string
	var expira time.Time
	err = db.QueryRow("SELECT token_hash, expira_en, ip, user_agent FROM sesiones WHERE token_hash = $1",
		testsupport.HashToken(t, token)).Scan(&hash, &expira, &ip, &agente)
	if err != nil || hash != testsupport.HashToken(t, token) || !expira.UTC().Equal(ahora.Add(24*time.Hour)) ||
		ip != strings.Repeat("i", 45) || agente != strings.Repeat("ñ", 255) {
		t.Fatalf("fila incorrecta: %v, %q, %q, %q, %v", err, hash, ip, agente, expira)
	}
	if _, err := s.Autenticar(peticionSesion(token)); err != nil {
		t.Fatal(err)
	}
}

func TestDefectosSesion(t *testing.T) {
	c := conDefectos(config.Config{})
	if c.SesionInactividad != 8*time.Hour || c.SesionAbsoluta != 24*time.Hour || c.LoginMaxFallosIP != 20 ||
		c.LoginMaxFallosCorreoIP != 10 || c.LoginMaxFallosCorreo != 50 || c.LoginVentana != 15*time.Minute {
		t.Fatalf("valores por defecto: %+v", c)
	}
	c = config.Config{
		SesionInactividad: time.Hour, SesionAbsoluta: 2 * time.Hour, LoginMaxFallosIP: 1,
		LoginMaxFallosCorreoIP: 2, LoginMaxFallosCorreo: 3, LoginVentana: time.Minute,
	}
	got := conDefectos(c)
	if got.SesionInactividad != c.SesionInactividad || got.SesionAbsoluta != c.SesionAbsoluta ||
		got.LoginMaxFallosIP != c.LoginMaxFallosIP || got.LoginMaxFallosCorreoIP != c.LoginMaxFallosCorreoIP ||
		got.LoginMaxFallosCorreo != c.LoginMaxFallosCorreo || got.LoginVentana != c.LoginVentana {
		t.Fatal("se modificaron valores configurados")
	}
}
