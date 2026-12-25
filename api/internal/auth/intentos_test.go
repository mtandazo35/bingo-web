package auth

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func TestReservarCerrarYBorrarIntento(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{})
	s.ahora = func() time.Time { return ahora }
	ctx := context.Background()
	correo := " " + strings.Repeat("A", 1) + "na@Ejemplo.TEST "
	ip := strings.Repeat("1", 50)
	ua := strings.Repeat("n", 260)
	id, err := s.reservarIntento(ctx, correo, ip, "192.0.2.1", ua, s.ahoraUTC())
	if err != nil {
		t.Fatal(err)
	}
	var guardadoCorreo, guardadaIP, ipClave, agente, resultado string
	if err := db.QueryRow(`SELECT correo, ip, ip_clave, user_agent, resultado
		FROM accesos WHERE id = $1`, id).Scan(
		&guardadoCorreo, &guardadaIP, &ipClave, &agente, &resultado); err != nil {
		t.Fatal(err)
	}
	if guardadoCorreo != "ana@ejemplo.test" || guardadaIP != strings.Repeat("1", maxIP) ||
		ipClave != "192.0.2.1" || agente != strings.Repeat("n", maxUserAgent) ||
		resultado != "pendiente" {
		t.Fatalf("reserva incorrecta: %q %q %q %d %q", guardadoCorreo, guardadaIP,
			ipClave, len(agente), resultado)
	}
	usuario := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{
		Correo: "ana@ejemplo.test",
	})
	if err := s.cerrarIntento(ctx, db, id, usuario.ID, correo, "clave_incorrecta"); err != nil {
		t.Fatal(err)
	}
	var resultadoCerrado string
	var usuarioID sql.NullInt64
	if err := db.QueryRow(`SELECT resultado, usuario_id FROM accesos WHERE id = $1`, id).
		Scan(&resultadoCerrado, &usuarioID); err != nil {
		t.Fatal(err)
	}
	if resultadoCerrado != "clave_incorrecta" || !usuarioID.Valid || usuarioID.Int64 != usuario.ID {
		t.Fatalf("cierre incorrecto: %q, %+v", resultadoCerrado, usuarioID)
	}
	if err := s.borrarIntento(ctx, db, id); err != nil {
		t.Fatal(err)
	}
	var cantidad int
	if err := db.QueryRow("SELECT COUNT(*) FROM accesos WHERE id = $1", id).Scan(&cantidad); err != nil {
		t.Fatal(err)
	}
	if cantidad != 0 {
		t.Fatalf("la fila sigue presente: %d", cantidad)
	}
}

func TestReservarIntentoCancelado(t *testing.T) {
	db := testsupport.NuevaBD(t)
	s := NewService(db, config.Config{})
	ctx, cancelar := context.WithCancel(context.Background())
	cancelar()
	_, err := s.reservarIntento(ctx, "ana@ejemplo.test", "192.0.2.1", "192.0.2.1", "ua", time.Now())
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("error de reserva: %v", err)
	}
	var cantidad int
	if err := db.QueryRow("SELECT COUNT(*) FROM accesos").Scan(&cantidad); err != nil {
		t.Fatal(err)
	}
	if cantidad != 0 {
		t.Fatalf("insertó %d filas con contexto cancelado", cantidad)
	}
}
