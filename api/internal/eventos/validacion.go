package eventos

import (
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const (
	// MaxHojasPorPedido y MaxHojasPorEvento acotan el trabajo de una petición y el tamaño de un evento.
	MaxHojasPorPedido = 2000
	MaxHojasPorEvento = 10000
	// MaxHojasPorPDF acota la memoria que ocupa un PDF.
	MaxHojasPorPDF = 2000
	maxPremios     = 12
	maxPremio      = 60
	minCasillas    = 4
	maxNumero      = 900000
)

var (
	reColor  = regexp.MustCompile(`^#[0-9a-f]{6}$`)
	reHora   = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)
	reFigura = regexp.MustCompile(`^[01]{25}$`)
)

// Entrada son los datos editables de un evento.
type Entrada struct {
	Titulo        string   `json:"titulo"`
	Subtitulo     string   `json:"subtitulo"`
	Organizador   string   `json:"organizador"`
	Lugar         string   `json:"lugar"`
	Fecha         string   `json:"fecha"`
	Hora          string   `json:"hora"`
	Valor         string   `json:"valor"`
	Nota          string   `json:"nota"`
	Centro        string   `json:"centro"`
	Premios       []string `json:"premios"`
	Color         string   `json:"color"`
	TablasPorHoja int      `json:"tablas_por_hoja"`
	Figuras       []string `json:"figuras"`
	NumeroInicial int      `json:"numero_inicial"`
	// NumerosIguales pone los mismos números en todas las tablas de la hoja: la misma hoja sirve para varias jugadas.
	NumerosIguales bool `json:"numeros_iguales"`
	// Encabezado nulo es el normal.
	Encabezado *Encabezado     `json:"encabezado"`
	Imagenes   []EntradaImagen `json:"imagenes"`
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

// validar normaliza la entrada y devuelve todos los errores a la vez.
func (e *Entrada) validar() error {
	campos := map[string]string{}
	textos := []struct {
		campo string
		valor *string
		max   int
	}{
		{"titulo", &e.Titulo, 80}, {"subtitulo", &e.Subtitulo, 120}, {"organizador", &e.Organizador, 160},
		{"lugar", &e.Lugar, 160}, {"valor", &e.Valor, 30}, {"nota", &e.Nota, 160}, {"centro", &e.Centro, 16},
	}
	for _, t := range textos {
		*t.valor = limpiar(*t.valor)
		if utf8.RuneCountInString(*t.valor) > t.max {
			campos[t.campo] = fmt.Sprintf("Máximo %d caracteres.", t.max)
		}
	}
	if e.Titulo == "" {
		campos["titulo"] = "El título es obligatorio."
	}
	if e.Fecha != "" {
		f, err := time.Parse(time.DateOnly, e.Fecha)
		if err != nil || f.Year() < 2000 || f.Year() > 2100 {
			campos["fecha"] = "La fecha no es válida."
		}
	}
	if e.Hora != "" && !reHora.MatchString(e.Hora) {
		campos["hora"] = "La hora no es válida."
	}
	e.Color = strings.ToLower(e.Color)
	if !reColor.MatchString(e.Color) {
		campos["color"] = "El color no es válido."
	}
	premios := []string{}
	for _, p := range e.Premios {
		if p = limpiar(p); p != "" {
			premios = append(premios, p)
		}
		if utf8.RuneCountInString(p) > maxPremio {
			campos["premios"] = fmt.Sprintf("Cada premio admite máximo %d caracteres.", maxPremio)
		}
	}
	if len(premios) > maxPremios {
		campos["premios"] = fmt.Sprintf("Máximo %d premios.", maxPremios)
	}
	e.Premios = premios
	switch e.TablasPorHoja {
	case 1, 2, 4, 6:
		if len(e.Figuras) != e.TablasPorHoja {
			campos["figuras"] = "Debe haber una figura por cada tabla de la hoja."
		}
	default:
		campos["tablas_por_hoja"] = "Elige 1, 2, 4 o 6 tablas."
	}
	for i, f := range e.Figuras {
		if !reFigura.MatchString(f) {
			campos["figuras"] = "La figura no es válida."
			break
		}
		if strings.Count(f, "1") < minCasillas {
			campos["figuras"] = fmt.Sprintf("La tabla %d necesita al menos %d casillas.", i+1, minCasillas)
			break
		}
	}
	if e.NumeroInicial < 1 || e.NumeroInicial > maxNumero {
		campos["numero_inicial"] = fmt.Sprintf("Debe estar entre 1 y %d.", maxNumero)
	}
	if e.Encabezado == nil {
		e.Encabezado = encabezadoNormal()
	}
	if m := e.Encabezado.validar(); m != "" {
		campos["encabezado"] = m
	}
	if m := e.validarImagenes(); m != "" {
		campos["imagenes"] = m
	}
	if len(campos) > 0 {
		return &ErrValidacion{Campos: campos}
	}
	return nil
}
