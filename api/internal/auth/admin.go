package auth

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/base64"
	"errors"
	"strings"

	"bingo-web.local/api/internal/auditoria"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/dbx"
	"bingo-web.local/api/internal/password"
)

var (
	ErrYaHayAdministrador = errors.New("ya existe un administrador activo")
	ErrCorreoEnUso        = errors.New("el correo ya está en uso")
	ErrCorreoInvalido     = errors.New("correo inválido")
)

const (
	sqlBloquearAdminInicial = `SELECT pg_advisory_xact_lock(hashtextextended('admin-inicial', 0))`
	sqlExisteAdminActivo    = `SELECT EXISTS
		(SELECT 1 FROM usuarios WHERE rol = 1 AND activo)`
	sqlInsertarAdminInicial = `INSERT INTO usuarios
		(nombre, apellido, correo, clave_hash, rol, activo)
		VALUES ($1, $2, $3, $4, $5, TRUE) RETURNING id`
)

// CrearAdministradorInicial crea el primer administrador con una clave aleatoria.
func CrearAdministradorInicial(
	ctx context.Context, db *sql.DB, correo, nombre, apellido string,
) (clave string, err error) {
	correo = NormalizarCorreo(correo)
	if !correoInicialValido(correo) {
		return "", ErrCorreoInvalido
	}
	clave, err = claveInicial(correo)
	if err != nil {
		return "", err
	}
	hash, err := password.Hash(clave)
	if err != nil {
		return "", err
	}
	err = dbx.ConTx(ctx, db, func(tx *sql.Tx) error {
		var bloqueado any
		if err := tx.QueryRowContext(ctx, sqlBloquearAdminInicial).Scan(&bloqueado); err != nil {
			return err
		}
		var existe bool
		if err := tx.QueryRowContext(ctx, sqlExisteAdminActivo).Scan(&existe); err != nil {
			return err
		}
		if existe {
			return ErrYaHayAdministrador
		}
		var id int64
		if err := tx.QueryRowContext(ctx, sqlInsertarAdminInicial, nombre, apellido, correo, hash,
			int(authz.RolAdministrador)).Scan(&id); err != nil {
			if dbx.EsClaveDuplicada(err) {
				return ErrCorreoEnUso
			}
			return err
		}
		return auditoria.Registrar(ctx, tx, auditoria.Evento{
			Accion:       "usuario_creado",
			ObjetivoTipo: "usuario",
			ObjetivoID:   id,
			Detalle:      map[string]string{"origen": "admin-inicial"},
		})
	})
	if err != nil {
		return "", err
	}
	return clave, nil
}

func correoInicialValido(correo string) bool {
	return correo != "" && len([]rune(correo)) <= 100 &&
		strings.Count(correo, "@") == 1 && !strings.ContainsAny(correo, " \t\r\n") &&
		!strings.HasPrefix(correo, "@") && !strings.HasSuffix(correo, "@")
}

func claveInicial(correo string) (string, error) {
	for {
		bytes := make([]byte, 18)
		if _, err := rand.Read(bytes); err != nil {
			return "", err
		}
		clave := base64.RawURLEncoding.EncodeToString(bytes)
		if password.ValidarNueva(clave, correo) == nil {
			return clave, nil
		}
	}
}
