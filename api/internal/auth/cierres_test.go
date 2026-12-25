package auth

import (
	"context"
	"testing"
	"time"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

// Cada fin de sesión deja una sola fila en accesos, con su motivo, y no cuenta como intento fallido.
func TestCierresQuedanEnAccesosSinContarComoFallos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	s := NewService(db, config.Config{LoginMaxFallosCorreo: 1, LoginMaxFallosCorreoIP: 1, LoginMaxFallosIP: 1})
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	entrar := func(actual string) string {
		t.Helper()
		n, err := s.Login(ctx, ParamsLogin{Correo: u.Correo, Clave: u.Clave, IP: "192.0.2.7", UserAgent: "Prueba", TokenActual: actual})
		if err != nil {
			t.Fatalf("los cierres bloquearon la entrada: %v", err)
		}
		return n.Token
	}
	segundo := entrar(entrar(""))
	for range 2 { // repetir el cierre no añade otra fila
		if err := s.Logout(ctx, segundo); err != nil {
			t.Fatal(err)
		}
	}
	entrar("")
	if err := s.RevocarSesionesDeUsuario(ctx, u.ID, 0, MotivoClaveFijada); err != nil {
		t.Fatal(err)
	}
	// Una sesión ya caducada no «se cerró» ahora.
	hace := time.Now().Add(-48 * time.Hour)
	testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID, CreadaEn: hace, UltimoUso: hace, ExpiraEn: hace.Add(time.Hour)})
	if err := s.RevocarSesionesDeUsuario(ctx, u.ID, 0, MotivoCuentaDesactivada); err != nil {
		t.Fatal(err)
	}
	entrar("")
	filas, err := db.Query(`SELECT resultado || ':' || motivo || ip || user_agent FROM accesos
		WHERE usuario_id = $1 AND correo = $2 AND resultado <> 'ok' ORDER BY id`, u.ID, u.Correo)
	if err != nil {
		t.Fatal(err)
	}
	defer filas.Close()
	got := ""
	for filas.Next() {
		var x string
		if err := filas.Scan(&x); err != nil {
			t.Fatal(err)
		}
		got += x + " "
	}
	if want := "sesion_revocada:nuevo_ingreso192.0.2.7Prueba salida:192.0.2.7Prueba sesion_revocada:clave_fijada192.0.2.7Prueba "; got != want {
		t.Fatalf("cierres = %q, se esperaba %q", got, want)
	}
}
