// Package eventos gestiona los bingos: su configuración, las hojas de cartones generadas y su impresión en PDF.
//
// Bloqueos: toda escritura toma primero la fila del evento (FOR UPDATE); así dos generaciones a la vez del mismo
// evento van una detrás de otra y la numeración no tiene huecos ni repetidos.
package eventos

import "time"

// Evento es la representación pública de un bingo.
type Evento struct {
	ID             int64      `json:"id"`
	Titulo         string     `json:"titulo"`
	Subtitulo      string     `json:"subtitulo"`
	Organizador    string     `json:"organizador"`
	Lugar          string     `json:"lugar"`
	Fecha          string     `json:"fecha"`
	Hora           string     `json:"hora"`
	Valor          string     `json:"valor"`
	Nota           string     `json:"nota"`
	Centro         string     `json:"centro"`
	Premios        []string   `json:"premios"`
	Color          string     `json:"color"`
	TablasPorHoja  int        `json:"tablas_por_hoja"`
	Figuras        []string   `json:"figuras"`
	NumeroInicial  int        `json:"numero_inicial"`
	NumerosIguales bool       `json:"numeros_iguales"`
	Encabezado     Encabezado `json:"encabezado"`
	Imagenes       []Imagen   `json:"imagenes"`
	Archivado      bool       `json:"archivado"`
	Hojas          int        `json:"hojas"`
	UltimoNumero   int        `json:"ultimo_numero"`
	CreadoEn       time.Time  `json:"creado_en"`
	ActualizadoEn  time.Time  `json:"actualizado_en"`
}

// Hoja es una hoja generada con sus cartones, en el orden en que se imprimen.
type Hoja struct {
	Numero   int     `json:"numero"`
	Codigo   string  `json:"codigo"`
	Cartones [][]int `json:"cartones"`
}

// Actor es quien hace un cambio (para la auditoría).
type Actor struct {
	ID int64
	IP string
}
