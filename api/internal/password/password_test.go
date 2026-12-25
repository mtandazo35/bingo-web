package password

import (
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestCostPorDefecto(t *testing.T) {
	if Cost != 12 {
		t.Fatalf("Cost = %d; se esperaba 12", Cost)
	}
}

func TestHashYVerify(t *testing.T) {
	bajarCoste(t)
	hash, err := Hash("clave-valida-123")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(hash, "$2a$") {
		t.Fatalf("prefijo bcrypt inesperado: %q", hash[:4])
	}
	if !Verify(hash, "clave-valida-123") || Verify(hash, "otra-clave-valida") {
		t.Fatal("verificación bcrypt incorrecta")
	}
}

func TestVerifyHashesInvalidos(t *testing.T) {
	for _, hash := range []string{"", "no-es-un-hash", "$2a$10$truncado"} {
		if Verify(hash, "cualquier-clave") {
			t.Errorf("Verify aceptó %q", hash)
		}
	}
}

func TestHashDemasiadoLargo(t *testing.T) {
	bajarCoste(t)
	if _, err := Hash(strings.Repeat("a", 73)); err == nil {
		t.Fatal("Hash aceptó 73 bytes")
	}
}

func TestValidarNueva(t *testing.T) {
	cases := []struct {
		nombre string
		raw    string
		correo string
		error  string
	}{
		{"nueve runas", "123456789", "", "La contraseña debe tener al menos 10 caracteres."},
		{"diez runas", "1234567890", "", ""},
		{"tildes", "ñandúñandú", "", ""},
		{"73 bytes", strings.Repeat("a", 73), "", "La contraseña es demasiado larga (máximo 72 bytes)."},
		{"72 bytes", strings.Repeat("a", 72), "", ""},
		{"tabulador", "clave\tvalida123", "", "La contraseña no puede contener caracteres de control."},
		{"DEL", "clave\x7fvalida123", "", "La contraseña no puede contener caracteres de control."},
		{"igual correo", " Ana@Ejemplo.test ", "ana@ejemplo.test", "La contraseña no puede ser igual al correo."},
	}
	for _, caso := range cases {
		t.Run(caso.nombre, func(t *testing.T) {
			err := ValidarNueva(caso.raw, caso.correo)
			if caso.error == "" {
				if err != nil {
					t.Fatalf("ValidarNueva() = %v", err)
				}
				return
			}
			if err == nil || err.Error() != caso.error {
				t.Fatalf("ValidarNueva() = %v; se esperaba %q", err, caso.error)
			}
			if strings.Contains(err.Error(), caso.raw) {
				t.Fatal("el error contiene la clave probada")
			}
		})
	}
}

func bajarCoste(t *testing.T) {
	t.Helper()
	anterior := Cost
	Cost = bcrypt.MinCost
	t.Cleanup(func() { Cost = anterior })
}
