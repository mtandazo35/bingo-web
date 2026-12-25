package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"strings"
	"unicode/utf8"
)

const (
	maxCorreo       = 100
	maxIP           = 45
	maxUserAgent    = 255
	bytesToken      = 32
	largoTokenTexto = 43
)

// nuevoToken genera el valor de la cookie y el hash que se guarda en la base.
func nuevoToken() (token, hash string, err error) {
	b := make([]byte, bytesToken)
	if _, err := rand.Read(b); err != nil {
		return "", "", err
	}
	sum := sha256.Sum256(b)
	return base64.RawURLEncoding.EncodeToString(b), hex.EncodeToString(sum[:]), nil
}

// hashDeToken rechaza valores que no son una codificación canónica del token.
func hashDeToken(token string) (string, bool) {
	if len(token) != largoTokenTexto {
		return "", false
	}
	b, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(b) != bytesToken {
		return "", false
	}
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:]), true
}

// NormalizarCorreo elimina NUL y espacios exteriores y convierte a minúsculas.
func NormalizarCorreo(correo string) string {
	return strings.ToLower(strings.TrimSpace(strings.ReplaceAll(correo, "\x00", "")))
}

// recortarRunas convierte a UTF-8 válido y limita la longitud en caracteres.
func recortarRunas(s string, n int) string {
	s = strings.ToValidUTF8(s, "�")
	if n <= 0 {
		return ""
	}
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	i := 0
	for pos := range s {
		if i == n {
			return s[:pos]
		}
		i++
	}
	return s
}
