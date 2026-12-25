// Package testsupport proporciona semillas reutilizables para pruebas de integración.
package testsupport

import (
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"fmt"
	"strings"
	"testing"
	"time"

	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/password"
	"golang.org/x/crypto/bcrypt"
)

// PermisosOperador son los que trae el rol Operador recién instalado.
var PermisosOperador = []authz.Permiso{authz.PermEventosEliminar, authz.PermEventosGestionar, authz.PermEventosJugar}

// UsuarioSemilla describe un usuario a insertar. Los campos vacíos reciben valores inventados y únicos.
type UsuarioSemilla struct {
	Nombre, Apellido, Correo, Telefono, Direccion string
	// Clave en claro; se guarda su hash. Vacía → "Clave-de-prueba-1".
	Clave string
	// HashClave, si se indica, se guarda tal cual en vez del hash de Clave.
	HashClave string
	// Rol: 0 → authz.RolOperador.
	Rol      authz.Rol
	Inactivo bool
}

// UsuarioCreado es lo que devuelve CrearUsuario.
type UsuarioCreado struct {
	ID     int64
	Correo string
	Clave  string
}

// CrearUsuario inserta un usuario directamente en la tabla (sin pasar por el servicio).
func CrearUsuario(t testing.TB, db *sql.DB, u UsuarioSemilla) UsuarioCreado {
	t.Helper()
	if password.Cost > bcrypt.MinCost {
		password.Cost = bcrypt.MinCost
	}
	if u.Nombre == "" {
		u.Nombre = "Usuario"
	}
	if u.Apellido == "" {
		u.Apellido = "Prueba"
	}
	if u.Correo == "" {
		var b [4]byte
		if _, err := rand.Read(b[:]); err != nil {
			t.Fatal(err)
		}
		u.Correo = fmt.Sprintf("u%x@ejemplo.test", b)
	}
	u.Correo = strings.ToLower(u.Correo)
	if u.Clave == "" {
		u.Clave = "Clave-de-prueba-1"
	}
	hash := u.HashClave
	if hash == "" {
		var err error
		hash, err = password.Hash(u.Clave)
		if err != nil {
			t.Fatal(err)
		}
	}
	if u.Rol == 0 {
		u.Rol = authz.RolOperador
	}
	activo := !u.Inactivo
	const insertar = `INSERT INTO usuarios
		(nombre, apellido, correo, telefono, direccion, clave_hash, rol, activo)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`
	var id int64
	if err := db.QueryRow(insertar, u.Nombre, u.Apellido, u.Correo, u.Telefono,
		u.Direccion, hash, int(u.Rol), activo).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return UsuarioCreado{ID: id, Correo: u.Correo, Clave: u.Clave}
}

// SesionSemilla describe una sesión a insertar.
type SesionSemilla struct {
	UsuarioID int64
	// Token en claro; vacío → 32 bytes aleatorios en base64url sin relleno.
	Token string
	// Horas; cero → ahora, ahora y ahora + 24 h (todas en UTC).
	CreadaEn, UltimoUso, ExpiraEn time.Time
	Revocada                      bool
}

// CrearSesion inserta una sesión y devuelve su id y el token en claro.
func CrearSesion(t testing.TB, db *sql.DB, s SesionSemilla) (id int64, token string) {
	t.Helper()
	if s.Token == "" {
		b := make([]byte, 32)
		if _, err := rand.Read(b); err != nil {
			t.Fatal(err)
		}
		s.Token = base64.RawURLEncoding.EncodeToString(b)
	}
	hash := HashToken(t, s.Token)
	ahora := time.Now().UTC()
	if s.CreadaEn.IsZero() {
		s.CreadaEn = ahora
	}
	if s.UltimoUso.IsZero() {
		s.UltimoUso = s.CreadaEn
	}
	if s.ExpiraEn.IsZero() {
		s.ExpiraEn = s.CreadaEn.Add(24 * time.Hour)
	}
	var revocada any
	if s.Revocada {
		revocada = ahora
	}
	const insertar = `INSERT INTO sesiones
		(usuario_id, token_hash, creada_en, ultimo_uso, expira_en, revocada_en)
		VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`
	if err := db.QueryRow(insertar, s.UsuarioID, hash, s.CreadaEn.UTC(), s.UltimoUso.UTC(),
		s.ExpiraEn.UTC(), revocada).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id, s.Token
}

// HashToken devuelve SHA-256 de los 32 bytes decodificados del token base64url.
func HashToken(t testing.TB, token string) string {
	t.Helper()
	b, err := base64.RawURLEncoding.DecodeString(token)
	if err != nil || len(b) != 32 {
		t.Fatalf("token inválido: se esperaban 32 bytes base64url: %v", err)
	}
	h := sha256.Sum256(b)
	return hex.EncodeToString(h[:])
}
