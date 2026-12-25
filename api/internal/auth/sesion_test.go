package auth

import (
	"encoding/base64"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestTokenSesion(t *testing.T) {
	token, hash, err := nuevoToken()
	if err != nil {
		t.Fatal(err)
	}
	b, err := base64.RawURLEncoding.Strict().DecodeString(token)
	if err != nil || len(token) != 43 || len(b) != 32 {
		t.Fatalf("token inválido: %q, %v", token, err)
	}
	if obtenido, ok := hashDeToken(token); !ok || obtenido != hash {
		t.Fatal("el hash del token no coincide")
	}
	otro, _, err := nuevoToken()
	if err != nil || otro == token {
		t.Fatalf("tokens repetidos o error: %v", err)
	}
	for _, invalido := range []string{"", strings.Repeat("A", 42), strings.Repeat("A", 44),
		strings.Repeat("!", 43), strings.Repeat("A", 42) + "B"} {
		if _, ok := hashDeToken(invalido); ok {
			t.Errorf("token aceptado: %q", invalido)
		}
	}
}

func TestNormalizacionSesion(t *testing.T) {
	if got := NormalizarCorreo(" Ana@Ejemplo.TEST\x00 "); got != "ana@ejemplo.test" {
		t.Fatalf("correo: %q", got)
	}
	if got := recortarRunas(strings.Repeat("ñ", 300), 255); utf8.RuneCountInString(got) != 255 {
		t.Fatal("longitud incorrecta")
	}
	if got := recortarRunas("a\xffb", 3); !utf8.ValidString(got) {
		t.Fatal("UTF-8 inválido")
	}
}
