package auth

import (
	"context"
	"database/sql"
	"strconv"
	"testing"
	"time"

	"bingo-web.local/api/internal/config"
	"bingo-web.local/api/internal/testsupport"
)

func insertarAccesoPrueba(
	t *testing.T, db *sql.DB, correo, ipClave, resultado string, creado time.Time,
) {
	t.Helper()
	if _, err := db.Exec(`INSERT INTO accesos (correo, ip, ip_clave, user_agent, resultado, creado_en)
		VALUES ($1, '192.0.2.1', $2, '', $3, $4)`, correo, ipClave, resultado, creado); err != nil {
		t.Fatal(err)
	}
}

func TestReglasSuperadasPorParIPYCorreo(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{LoginVentana: 15 * time.Minute})
	s.ahora = func() time.Time { return ahora }
	fallo := "clave_incorrecta"
	for i := 0; i < 10; i++ {
		insertarAccesoPrueba(t, db, "par@ejemplo.test", "192.0.2.1", fallo, ahora)
	}
	reglas, err := s.reglasSuperadas(context.Background(), origen{
		ipClave: "192.0.2.1", correo: "par@ejemplo.test",
	}, ahora)
	if err != nil || !contieneRegla(reglas, reglaPar) {
		t.Fatalf("regla de par: %v, %v", reglas, err)
	}
	reglas, err = s.reglasSuperadas(context.Background(), origen{
		ipClave: "192.0.2.2", correo: "par@ejemplo.test",
	}, ahora)
	if err != nil || contieneRegla(reglas, reglaPar) {
		t.Fatalf("otro par superó la regla: %v, %v", reglas, err)
	}
	for i := 0; i < 20; i++ {
		insertarAccesoPrueba(t, db, "ip-"+strconv.Itoa(i)+"@ejemplo.test", "192.0.2.3",
			fallo, ahora)
	}
	reglas, err = s.reglasSuperadas(context.Background(), origen{ipClave: "192.0.2.3"}, ahora)
	if err != nil || !contieneRegla(reglas, reglaIP) {
		t.Fatalf("regla de IP: %v, %v", reglas, err)
	}
	for i := 0; i < 50; i++ {
		insertarAccesoPrueba(t, db, "global@ejemplo.test", "192.0.2."+strconv.Itoa(i+10),
			fallo, ahora)
	}
	reglas, err = s.reglasSuperadas(context.Background(), origen{
		correo: "global@ejemplo.test", ipClave: "192.0.2.90",
	}, ahora)
	if err != nil || !contieneRegla(reglas, reglaCorreo) {
		t.Fatalf("regla global: %v, %v", reglas, err)
	}
}

func TestConteoIgnoraExitosYFilasVencidas(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{LoginMaxFallosCorreoIP: 1, LoginVentana: 15 * time.Minute})
	fallo := "clave_incorrecta"
	insertarAccesoPrueba(t, db, "cuenta@ejemplo.test", "192.0.2.1", "ok", ahora)
	insertarAccesoPrueba(t, db, "cuenta@ejemplo.test", "192.0.2.1", fallo,
		ahora.Add(-16*time.Minute))
	reglas, err := s.reglasSuperadas(context.Background(), origen{
		correo: "cuenta@ejemplo.test", ipClave: "192.0.2.1",
	}, ahora)
	if err != nil || contieneRegla(reglas, reglaPar) {
		t.Fatalf("éxitos o filas fuera de ventana contaron: %v, %v", reglas, err)
	}
	insertarAccesoPrueba(t, db, "pendiente-vieja@ejemplo.test", "192.0.2.2", "pendiente",
		ahora.Add(-3*time.Minute))
	insertarAccesoPrueba(t, db, "pendiente-nueva@ejemplo.test", "192.0.2.2", "pendiente",
		ahora.Add(-10*time.Second))
	n, err := s.contar(context.Background(), reglaIP, origen{ipClave: "192.0.2.2"}, s.periodoDe(ahora))
	if err != nil || n != 1 {
		t.Fatalf("pendientes contadas = %d, %v; se esperaba 1", n, err)
	}
}

func TestEsperaHastaDejaDeSuperarLaRegla(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{
		LoginMaxFallosIP: 100, LoginMaxFallosCorreoIP: 3,
		LoginMaxFallosCorreo: 100, LoginVentana: 15 * time.Minute,
	})
	s.ahora = func() time.Time { return ahora }
	for i := 0; i < 4; i++ {
		insertarAccesoPrueba(t, db, "espera@ejemplo.test", "192.0.2.5", "clave_incorrecta",
			ahora.Add(-time.Duration(10+i*10)*time.Second))
	}
	origenPrueba := origen{correo: "espera@ejemplo.test", ipClave: "192.0.2.5"}
	reglas, err := s.reglasSuperadas(context.Background(), origenPrueba, ahora)
	if err != nil || !contieneRegla(reglas, reglaPar) {
		t.Fatalf("regla no superada: %v, %v", reglas, err)
	}
	espera, err := s.esperaHasta(context.Background(), []regla{reglaPar}, origenPrueba, ahora)
	if err != nil || espera <= 0 || espera > s.cfg.LoginVentana {
		t.Fatalf("espera fuera de rango: %v, %v", espera, err)
	}
	reglas, err = s.reglasSuperadas(context.Background(), origenPrueba, ahora.Add(espera))
	if err != nil || contieneRegla(reglas, reglaPar) {
		t.Fatalf("la regla sigue superada tras %v: %v, %v", espera, reglas, err)
	}
}

func TestReservasPendientesCuentanAntesDeComprobarClave(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ahora := time.Date(2026, 1, 2, 3, 4, 5, 0, time.UTC)
	s := NewService(db, config.Config{
		LoginMaxFallosIP: 100, LoginMaxFallosCorreoIP: 3,
		LoginMaxFallosCorreo: 100, LoginVentana: 15 * time.Minute,
	})
	s.ahora = func() time.Time { return ahora }
	for i := 0; i < 3; i++ {
		if _, err := s.reservarIntento(context.Background(), "reserva@ejemplo.test",
			"192.0.2.8", "192.0.2.8", "ua", s.ahoraUTC()); err != nil {
			t.Fatal(err)
		}
	}
	reglas, err := s.reglasSuperadas(context.Background(), origen{
		correo: "reserva@ejemplo.test", ipClave: "192.0.2.8",
	}, ahora)
	if err != nil || !contieneRegla(reglas, reglaPar) {
		t.Fatalf("la cuarta solicitud no vio las reservas: %v, %v", reglas, err)
	}
}

func contieneRegla(reglas []regla, buscada regla) bool {
	for _, actual := range reglas {
		if actual == buscada {
			return true
		}
	}
	return false
}
