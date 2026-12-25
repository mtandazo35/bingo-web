package usuarios

import (
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/authz"
	"bingo-web.local/api/internal/password"
)

const (
	maxNombre    = 100
	maxCorreo    = 100
	maxDireccion = 255
)

var (
	reCorreo   = regexp.MustCompile(`^[a-z0-9.!#$%&'*+/=?^_{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$`)
	reTelefono = regexp.MustCompile(`^[0-9]{7,10}$`)
)

// DatosPersonales es lo que cada persona puede cambiar de sí misma.
type DatosPersonales struct {
	Nombre    string `json:"nombre"`
	Apellido  string `json:"apellido"`
	Telefono  string `json:"telefono"`
	Direccion string `json:"direccion"`
}

// Datos son los campos que edita el administrador. La clave no está: tiene su propia ruta.
type Datos struct {
	DatosPersonales
	Correo string    `json:"correo"`
	Rol    authz.Rol `json:"rol"`
}

// Alta son los datos de un usuario nuevo.
type Alta struct {
	Datos
	Clave string `json:"clave"`
}

// limpiar quita los caracteres de control y los espacios sobrantes.
func limpiar(s string) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == utf8.RuneError {
			return ' '
		}
		return r
	}, s)
	return strings.Join(strings.Fields(s), " ")
}

func (d *DatosPersonales) revisar(campos map[string]string) {
	for _, t := range []struct {
		campo, vacio string
		valor        *string
		max          int
	}{
		{"nombre", "El nombre es obligatorio.", &d.Nombre, maxNombre},
		{"apellido", "El apellido es obligatorio.", &d.Apellido, maxNombre},
		{"direccion", "", &d.Direccion, maxDireccion},
	} {
		*t.valor = limpiar(*t.valor)
		if *t.valor == "" && t.vacio != "" {
			campos[t.campo] = t.vacio
		}
		if n := utf8.RuneCountInString(*t.valor); n > t.max {
			campos[t.campo] = fmt.Sprintf("Máximo %d caracteres (llevas %d).", t.max, n)
		}
	}
	d.Telefono = limpiar(d.Telefono)
	if d.Telefono != "" && !reTelefono.MatchString(d.Telefono) {
		campos["telefono"] = "Escribe de 7 a 10 dígitos, sin espacios ni signos."
	}
}

func (d *Datos) revisar(campos map[string]string) {
	d.DatosPersonales.revisar(campos)
	d.Correo = auth.NormalizarCorreo(d.Correo)
	switch {
	case d.Correo == "":
		campos["correo"] = "El correo es obligatorio."
	case len(d.Correo) > maxCorreo:
		campos["correo"] = fmt.Sprintf("Máximo %d caracteres.", maxCorreo)
	case !reCorreo.MatchString(d.Correo):
		campos["correo"] = "El correo no es válido."
	}
	if d.Rol < 1 || d.Rol > maxIDRol {
		campos["rol"] = "Elige un rol."
	}
}

func revisarClave(campos map[string]string, campo, clave, correo string) {
	var e *password.ErrClave
	if err := password.ValidarNueva(clave, correo); errors.As(err, &e) {
		campos[campo] = e.Mensaje
	}
}

func resultado(campos map[string]string) error {
	if len(campos) > 0 {
		return &ErrValidacion{Campos: campos}
	}
	return nil
}
