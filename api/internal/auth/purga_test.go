package auth

import (
	"context"
	"database/sql"
	"log/slog"
	"testing"
	"time"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func TestPurgarRetencionesYLotes(t *testing.T) {
	db := testsupport.NuevaBD(t)
	s := NewService(db, config.Config{SesionInactividad: 8 * time.Hour})
	ahora := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	s.ahora = func() time.Time { return ahora }
	tamanoLote = 2
	defer func() { tamanoLote = 1000 }()
	usuario := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	for i := 0; i < 5; i++ {
		insertarAccesoPurgable(t, db, ahora.Add(-91*24*time.Hour), "ok")
	}
	insertarAccesoPurgable(t, db, ahora.Add(-89*24*time.Hour), "ok")
	insertarAccesoPurgable(t, db, ahora.Add(-11*time.Minute), "pendiente")
	insertarAccesoPurgable(t, db, ahora.Add(-5*time.Minute), "pendiente")
	// Se borra porque expira_en ya superó la retención, aunque no esté revocada.
	insertarSesionPurgable(t, db, usuario.ID, ahora.Add(-20*24*time.Hour), time.Time{},
		ahora.Add(-8*24*time.Hour))
	// También se borra por expirar, aunque el último uso sea más reciente.
	insertarSesionPurgable(t, db, usuario.ID, ahora.Add(-20*24*time.Hour), time.Time{},
		ahora.Add(-6*24*time.Hour))
	// Se borra por revocación antigua.
	insertarSesionPurgable(t, db, usuario.ID, ahora.Add(-20*24*time.Hour),
		ahora.Add(-8*24*time.Hour), ahora.Add(-20*24*time.Hour))
	// Se borra por inactividad prolongada aunque no haya expirado.
	insertarSesionPurgable(t, db, usuario.ID, ahora.Add(24*time.Hour), time.Time{},
		ahora.Add(-8*24*time.Hour))
	// Se conserva porque la sesión sigue vigente y tuvo uso reciente.
	insertarSesionPurgable(t, db, usuario.ID, ahora.Add(24*time.Hour), time.Time{},
		ahora.Add(-time.Hour))
	accesos, sesiones, err := s.Purgar(context.Background())
	if err != nil || accesos != 6 || sesiones != 4 {
		t.Fatalf("Purgar() = %d, %d, %v; esperado 6, 4, nil", accesos, sesiones, err)
	}
}

func TestIniciarPurgaEjecutaUnaVezYTerminaAlCancelar(t *testing.T) {
	db := testsupport.NuevaBD(t)
	s := NewService(db, config.Config{})
	ahora := time.Now().UTC()
	s.ahora = func() time.Time { return ahora }
	insertarAccesoPurgable(t, db, ahora.Add(-100*24*time.Hour), "ok")
	ctx, cancelar := context.WithCancel(context.Background())
	termino := make(chan struct{})
	logger := slog.New(slog.NewTextHandler(testLogger{termino, cancelar}, nil))
	s.ConLogger(logger).IniciarPurga(ctx, time.Hour)
	<-termino
	var quedan int
	if err := db.QueryRow("SELECT count(*) FROM accesos").Scan(&quedan); err != nil || quedan != 0 {
		t.Fatalf("accesos restantes = %d, error = %v", quedan, err)
	}
}

type testLogger struct {
	termino  chan struct{}
	cancelar context.CancelFunc
}

func (h testLogger) Write(p []byte) (int, error) {
	h.cancelar()
	close(h.termino)
	return len(p), nil
}

func insertarAccesoPurgable(t *testing.T, db *sql.DB, fecha time.Time, resultado string) {
	t.Helper()
	const insertar = `INSERT INTO accesos (correo, ip, ip_clave, resultado, creado_en)
		VALUES ('prueba@local.test', '192.0.2.1', '192.0.2.1', $1, $2)`
	if _, err := db.Exec(insertar, resultado, fecha); err != nil {
		t.Fatal(err)
	}
}

func insertarSesionPurgable(
	t *testing.T, db *sql.DB, usuarioID int64, expira time.Time, revocada, uso time.Time,
) {
	t.Helper()
	var fechaRevocada any
	if !revocada.IsZero() {
		fechaRevocada = revocada
	}
	const insertar = `INSERT INTO sesiones
		(usuario_id, token_hash, creada_en, ultimo_uso, expira_en, revocada_en)
		VALUES ($1, md5(random()::text), $2, $3, $4, $5)`
	if _, err := db.Exec(insertar, usuarioID, uso, uso, expira, fechaRevocada); err != nil {
		t.Fatal(err)
	}
}
