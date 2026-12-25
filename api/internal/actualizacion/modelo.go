// Package actualizacion deja pedir una versión nueva desde la pantalla (docs/modulos/actualizacion.md).
//
// Este paquete no ejecuta nada: deja un pedido en una carpeta y lee cómo va. Quien actualiza es
// despliegue/actualizar.sh, lanzado por systemd como root.
package actualizacion

import (
	"errors"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var (
	// ErrSinPermiso indica que quien pide no es el Administrador.
	ErrSinPermiso = errors.New("actualizacion: sin permiso")
	// ErrEnCurso indica que ya hay una actualización corriendo.
	ErrEnCurso = errors.New("actualizacion: en curso")
	// ErrNoDisponible indica que la versión pedida no es la publicada.
	ErrNoDisponible = errors.New("actualizacion: versión no disponible")
	// ErrAnterior indica que la versión pedida es más vieja que la instalada.
	ErrAnterior = errors.New("actualizacion: versión anterior")
	// ErrSinNovedades indica que esa versión ya está instalada.
	ErrSinNovedades = errors.New("actualizacion: sin novedades")
	// ErrSinActualizador indica que el servicio del servidor no está instalado o no responde.
	ErrSinActualizador = errors.New("actualizacion: sin actualizador")
)

// Instalada es la versión que corre.
type Instalada struct {
	Version string `json:"version"`
	Commit  string `json:"commit"`
	Fecha   string `json:"fecha"`
}

// Disponible es la última versión publicada, tal como la dejó el actualizador en disponible.json.
type Disponible struct {
	Version      string    `json:"version"`
	Commit       string    `json:"commit"`
	Fecha        string    `json:"fecha"`
	Notas        string    `json:"notas"`
	ComprobadoEn time.Time `json:"comprobado_en"`
	// Error dice por qué no se pudo consultar; vacío si todo fue bien.
	Error string `json:"error"`
}

// Paso es uno de los pasos del actualizador: pendiente, en_curso, hecho o fallido.
type Paso struct {
	Nombre string `json:"nombre"`
	Estado string `json:"estado"`
}

// estado es lo que el actualizador deja en estado.json.
type estado struct {
	Codigo      string     `json:"codigo"`
	Origen      string     `json:"origen"`
	Desde       string     `json:"desde"`
	Hasta       string     `json:"hasta"`
	Inicio      time.Time  `json:"inicio"`
	Fin         *time.Time `json:"fin"`
	EnCurso     bool       `json:"en_curso"`
	Resultado   string     `json:"resultado"`
	PasoFallido string     `json:"paso_fallido"`
	Mensaje     string     `json:"mensaje"`
	Respaldo    string     `json:"respaldo"`
	Pasos       []Paso     `json:"pasos"`
}

// EnCurso es la actualización que está corriendo.
type EnCurso struct {
	Desde  string    `json:"desde"`
	Hasta  string    `json:"hasta"`
	Inicio time.Time `json:"inicio"`
	// Pasos está vacío hasta que el servidor recoge el pedido.
	Pasos []Paso `json:"pasos"`
}

// Actualizacion es una fila del historial.
type Actualizacion struct {
	ID        int64  `json:"id"`
	Desde     string `json:"version_desde"`
	Hasta     string `json:"version_hasta"`
	PedidoPor *int64 `json:"pedido_por"`
	// PedidoPorNombre está vacío si fue por consola o la cuenta ya no existe.
	PedidoPorNombre string     `json:"pedido_por_nombre"`
	Origen          string     `json:"origen"`
	Inicio          time.Time  `json:"inicio"`
	Fin             *time.Time `json:"fin"`
	// Resultado está vacío mientras corre.
	Resultado   string `json:"resultado"`
	PasoFallido string `json:"paso_fallido"`
	Mensaje     string `json:"mensaje"`
	Respaldo    string `json:"respaldo"`
}

// Vista es lo que enseña la pantalla.
type Vista struct {
	Instalada  Instalada   `json:"instalada"`
	Disponible *Disponible `json:"disponible"`
	HayNueva   bool        `json:"hay_nueva"`
	// Actualizador es false si el servicio del servidor no está instalado: solo se puede mirar la versión.
	Actualizador bool           `json:"actualizador"`
	EnCurso      *EnCurso       `json:"en_curso"`
	Ultima       *Actualizacion `json:"ultima"`
}

var formaVersion = regexp.MustCompile(`^v([0-9]{1,4})\.([0-9]{1,4})\.([0-9]{1,4})$`)

// comparar ordena dos versiones; la que no tiene forma de versión («desarrollo») va antes que cualquiera.
func comparar(a, b string) int { return numero(a) - numero(b) }

func numero(v string) int {
	m := formaVersion.FindStringSubmatch(v)
	if m == nil {
		return -1
	}
	total := 0
	for _, parte := range m[1:] {
		n, _ := strconv.Atoi(parte)
		total = total*10_000 + n
	}
	return total
}

func recortar(s string, n int) string {
	if r := []rune(strings.ToValidUTF8(s, "")); len(r) > n {
		return string(r[:n])
	}
	return strings.ToValidUTF8(s, "")
}
