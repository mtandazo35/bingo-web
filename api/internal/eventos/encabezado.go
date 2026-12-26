package eventos

import (
	"slices"
	"unicode/utf8"
)

// Encabezado es el aspecto de la parte de arriba de la hoja. Un color vacío es el automático.
type Encabezado struct {
	// Textos en falso no imprime título, subtítulo ni organizador: van dentro de una imagen.
	Textos            bool   `json:"textos"`
	Alineacion        string `json:"alineacion"`
	Fondo             string `json:"fondo"`
	Etiqueta          string `json:"etiqueta"`
	TituloTamano      string `json:"titulo_tamano"`
	TituloColor       string `json:"titulo_color"`
	SubtituloTamano   string `json:"subtitulo_tamano"`
	SubtituloColor    string `json:"subtitulo_color"`
	OrganizadorTamano string `json:"organizador_tamano"`
	OrganizadorColor  string `json:"organizador_color"`
	// SinQR no imprime el código QR. En negativo para que los bingos de antes, que no lo traen guardado, lo conserven.
	SinQR bool `json:"sin_qr"`
	// SinRotulo no imprime «Tabla 1»… encima de cada una: la hoja entera es una sola tabla y su número va una vez, arriba.
	SinRotulo bool `json:"sin_rotulo"`
}

func encabezadoNormal() *Encabezado {
	return &Encabezado{Textos: true, Alineacion: "centro", Etiqueta: "Organiza:", TituloTamano: "normal",
		SubtituloTamano: "normal", OrganizadorTamano: "normal"}
}

func (h *Encabezado) validar() string {
	h.Etiqueta = limpiar(h.Etiqueta)
	if utf8.RuneCountInString(h.Etiqueta) > 30 {
		return "El texto delante del organizador admite máximo 30 caracteres."
	}
	if !slices.Contains([]string{"izquierda", "centro", "derecha"}, h.Alineacion) {
		return "La alineación no es válida."
	}
	for _, t := range []string{h.TituloTamano, h.SubtituloTamano, h.OrganizadorTamano} {
		if !slices.Contains(tamanos, t) {
			return "El tamaño de un texto no es válido."
		}
	}
	for _, c := range []string{h.Fondo, h.TituloColor, h.SubtituloColor, h.OrganizadorColor} {
		if c != "" && !reColor.MatchString(c) {
			return "Un color del encabezado no es válido."
		}
	}
	return ""
}
