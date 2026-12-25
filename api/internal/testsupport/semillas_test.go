package testsupport_test

import (
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/password"
	"bingo-web.local/api/internal/testsupport"
)

func TestCrearUsuarioPredeterminado(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	var rol int
	var activo bool
	var correo, telefono, hash string
	if err := db.QueryRow(`SELECT rol, activo, correo, telefono, clave_hash
		FROM usuarios WHERE id = $1`, u.ID).Scan(&rol, &activo, &correo, &telefono, &hash); err != nil {
		t.Fatal(err)
	}
	if rol != 2 || !activo || telefono != "" || !strings.HasSuffix(correo, "@ejemplo.test") {
		t.Fatalf("valores inesperados: %d %v %q %q", rol, activo, correo, telefono)
	}
	if correo != strings.ToLower(correo) || !password.Verify(hash, "Clave-de-prueba-1") {
		t.Fatal("correo o hash de clave incorrecto")
	}
}

func TestCrearUsuarioAdministradorInactivo(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{
		Rol: authz.RolAdministrador, Inactivo: true, Correo: "Ana@Ejemplo.TEST",
	})
	var rol int
	var activo bool
	if err := db.QueryRow(`SELECT rol, activo FROM usuarios WHERE id = $1`, u.ID).Scan(&rol, &activo); err != nil {
		t.Fatal(err)
	}
	if rol != 1 || activo || u.Correo != "ana@ejemplo.test" {
		t.Fatalf("valores inesperados: %d %v %q", rol, activo, u.Correo)
	}
}

// El correo se guarda siempre en minúsculas (CHECK, ver TestRestriccionesCorreoYRol), así que la unicidad sin
// distinguir mayúsculas se comprueba con el mismo correo normalizado: lo rechaza el índice único sobre lower(correo).
func TestCorreoUnicoSinDistinguirMayusculas(t *testing.T) {
	db := testsupport.NuevaBD(t)
	testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Correo: "Ana@Ejemplo.TEST"})
	_, err := db.Exec(`INSERT INTO usuarios (nombre, apellido, correo, clave_hash, rol)
		VALUES ('A', 'B', 'ana@ejemplo.test', 'hash', 2)`)
	if !dbx.EsClaveDuplicada(err) {
		t.Fatalf("se esperaba clave duplicada; error: %v", err)
	}
}

func TestRestriccionesCorreoYRol(t *testing.T) {
	db := testsupport.NuevaBD(t)
	for _, caso := range []struct {
		correo string
		rol    int
	}{
		{correo: "MAYUSCULAS@ejemplo.test", rol: 2},
		{correo: "valido@ejemplo.test", rol: 0},
	} {
		_, err := db.Exec(`INSERT INTO usuarios (nombre, apellido, correo, clave_hash, rol)
			VALUES ('A', 'B', $1, 'hash', $2)`, caso.correo, caso.rol)
		if err == nil {
			t.Fatalf("se esperaba rechazo para correo=%q rol=%d", caso.correo, caso.rol)
		}
	}
}

func TestTelefonoNoUnico(t *testing.T) {
	db := testsupport.NuevaBD(t)
	for i := 0; i < 2; i++ {
		testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{Telefono: "0990000001"})
	}
}

func TestCrearSesionGuardaSoloHash(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	id, token := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
	var guardado string
	if err := db.QueryRow(`SELECT token_hash FROM sesiones WHERE id = $1`, id).Scan(&guardado); err != nil {
		t.Fatal(err)
	}
	b, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(b) != 32 {
		t.Fatalf("token inválido: %v", err)
	}
	h := sha256.Sum256(b)
	esperado := hex.EncodeToString(h[:])
	if guardado != esperado || guardado != testsupport.HashToken(t, token) || len(guardado) != 64 {
		t.Fatalf("hash inesperado: %q", guardado)
	}
	var columnas []string
	rows, err := db.Query(`SELECT token_hash, ip, user_agent, expira_en::text FROM sesiones WHERE id = $1`, id)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	if !rows.Next() {
		t.Fatal("no se encontró la sesión")
	}
	var tokenHash, ip, agente, expira string
	if err := rows.Scan(&tokenHash, &ip, &agente, &expira); err != nil {
		t.Fatal(err)
	}
	columnas = append(columnas, tokenHash, ip, agente, expira)
	for _, valor := range columnas {
		if strings.Contains(valor, token) {
			t.Fatal("el token aparece en una columna de texto")
		}
	}
}

func TestBorrarUsuarioBorraSesiones(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	testsupport.CrearSesion(t, db, testsupport.SesionSemilla{UsuarioID: u.ID})
	if _, err := db.Exec(`DELETE FROM usuarios WHERE id = $1`, u.ID); err != nil {
		t.Fatal(err)
	}
	var total int
	if err := db.QueryRow(`SELECT count(*) FROM sesiones WHERE usuario_id = $1`, u.ID).Scan(&total); err != nil {
		t.Fatal(err)
	}
	if total != 0 {
		t.Fatalf("quedaron %d sesiones", total)
	}
}

func TestAccesosResultadoYUsuarioOpcional(t *testing.T) {
	db := testsupport.NuevaBD(t)
	_, err := db.Exec(`INSERT INTO accesos (resultado, creado_en) VALUES ('invalido', now())`)
	if err == nil {
		t.Fatal("se esperaba rechazo de resultado inválido")
	}
	if _, err := db.Exec(`INSERT INTO accesos (resultado, creado_en)
		VALUES ('pendiente', now())`); err != nil {
		t.Fatal(err)
	}
}

func TestCrearSesionRevocadaYDuracionPredeterminada(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := testsupport.CrearUsuario(t, db, testsupport.UsuarioSemilla{})
	id, _ := testsupport.CrearSesion(t, db, testsupport.SesionSemilla{
		UsuarioID: u.ID, Revocada: true,
	})
	var creada, expira time.Time
	var revocada sql.NullTime
	if err := db.QueryRow(`SELECT creada_en, expira_en, revocada_en FROM sesiones WHERE id = $1`, id).
		Scan(&creada, &expira, &revocada); err != nil {
		t.Fatal(err)
	}
	if !revocada.Valid {
		t.Fatal("revocada_en quedó NULL")
	}
	diferencia := expira.Sub(creada.Add(24 * time.Hour))
	if diferencia < -time.Minute || diferencia > time.Minute {
		t.Fatalf("duración inesperada: %s", expira.Sub(creada))
	}
}
