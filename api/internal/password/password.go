// Package password hace el hash y la verificación de claves con bcrypt y valida las claves nuevas.
package password

import (
	"strings"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

// Cost es el coste de bcrypt de los hashes nuevos (12).
var Cost = 12

const (
	// MinRunas es la longitud mínima de una clave nueva.
	MinRunas = 10
	// MaxBytes es el máximo de bytes que admite bcrypt.
	MaxBytes = 72
)

// Hash calcula el bcrypt de la clave.
func Hash(raw string) (string, error) {
	b, err := bcrypt.GenerateFromPassword([]byte(raw), Cost)
	if err != nil {
		return "", err
	}
	return string(b), nil
}

// Verify compara una clave con su hash; devuelve false si el hash es inválido.
func Verify(hash, raw string) bool {
	return bcrypt.CompareHashAndPassword([]byte(hash), []byte(raw)) == nil
}

// ErrClave es un rechazo de validación con un mensaje apto para el usuario.
type ErrClave struct{ Mensaje string }

// Error devuelve el mensaje de validación.
func (e *ErrClave) Error() string { return e.Mensaje }

// ValidarNueva decide si una clave nueva es aceptable.
func ValidarNueva(raw, correo string) error {
	if utf8.RuneCountInString(raw) < MinRunas {
		return &ErrClave{"La contraseña debe tener al menos 10 caracteres."}
	}
	if len(raw) > MaxBytes {
		return &ErrClave{"La contraseña es demasiado larga (máximo 72 bytes)."}
	}
	for _, r := range raw {
		if r < 0x20 || r == 0x7f {
			return &ErrClave{"La contraseña no puede contener caracteres de control."}
		}
	}
	if strings.EqualFold(strings.TrimSpace(raw), strings.TrimSpace(correo)) {
		return &ErrClave{"La contraseña no puede ser igual al correo."}
	}
	return nil
}
