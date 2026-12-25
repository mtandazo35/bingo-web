// Package juego lleva el día del bingo: partidas, números cantados y comprobación de cartones ganadores.
//
// Bloqueos: toda escritura toma primero la fila del evento (FOR UPDATE), igual que el paquete eventos; así nunca se
// cruzan dos bolas, un cierre y una generación de hojas.
package juego

import (
	"errors"
	"time"
)

const (
	// MaxBola es el número más alto: B 1-15, I 16-30, N 31-45, G 46-60 y O 61-75.
	MaxBola = 75
	// Todas es el valor de Partida.Tabla cuando juegan a la vez todas las tablas de la hoja.
	Todas = 0
	// maxCompletos y maxAnteriores acotan las listas que se envían a la pantalla.
	maxCompletos  = 100
	maxAnteriores = 20
)

// Evento son los datos del bingo que necesita el tablero.
type Evento struct {
	ID            int64    `json:"id"`
	Titulo        string   `json:"titulo"`
	Subtitulo     string   `json:"subtitulo"`
	Color         string   `json:"color"`
	TablasPorHoja int      `json:"tablas_por_hoja"`
	Figuras       []string `json:"figuras"`
	Archivado     bool     `json:"archivado"`
	Hojas         int      `json:"hojas"`
}

// Ganador es un cartón comprobado y anotado.
type Ganador struct {
	Hoja  int `json:"hoja"`
	Tabla int `json:"tabla"`
	// Bola dice cuántas bolas iban cuando se completó.
	Bola int `json:"bola"`
}

// Partida es un juego de principio a fin. Bolas va en el orden en que se cantaron.
type Partida struct {
	ID        int64      `json:"id"`
	Numero    int        `json:"numero"`
	Tabla     int        `json:"tabla"`
	Bolas     []int      `json:"bolas"`
	Abierta   bool       `json:"abierta"`
	CreadaEn  time.Time  `json:"creada_en"`
	CerradaEn *time.Time `json:"cerrada_en"`
	Ganadores []Ganador  `json:"ganadores"`
}

// Estado es lo que pintan el tablero y la pantalla del público. Partida es la última, abierta o no.
type Estado struct {
	Evento     Evento    `json:"evento"`
	Partida    *Partida  `json:"partida"`
	Anteriores []Partida `json:"anteriores"`
}

// Completos resume los cartones que ya completaron su figura entre TODAS las hojas generadas, vendidas o no.
type Completos struct {
	Total int       `json:"total"`
	AUno  int       `json:"a_uno"`
	Hojas []Ganador `json:"hojas"`
}

// Tabla es un cartón de la hoja comprobada.
type Tabla struct {
	Tabla   int   `json:"tabla"`
	Numeros []int `json:"numeros"`
	Faltan  []int `json:"faltan"`
	// Bola es la que lo completó; 0 si todavía le falta alguna.
	Bola    int  `json:"bola"`
	Ganador bool `json:"ganador"`
}

// Comprobacion es una hoja auténtica con sus tablas en juego.
type Comprobacion struct {
	Hoja   int     `json:"hoja"`
	Codigo string  `json:"codigo"`
	Tablas []Tabla `json:"tablas"`
}

// Actor es quien hace un cambio (para la auditoría).
type Actor struct {
	ID int64
	IP string
}

var (
	// ErrNoExiste indica que el bingo o la hoja no existe.
	ErrNoExiste = errors.New("juego: no existe")
	// ErrArchivado indica que el bingo está archivado.
	ErrArchivado = errors.New("juego: bingo archivado")
	// ErrSinHojas indica que todavía no hay cartones con los que jugar.
	ErrSinHojas = errors.New("juego: sin hojas")
	// ErrAbierta indica que hay que cerrar antes la partida en curso.
	ErrAbierta = errors.New("juego: hay una partida abierta")
	// ErrCerrada indica que la partida ya terminó.
	ErrCerrada = errors.New("juego: partida cerrada")
	// ErrCambio indica que otra persona cambió la partida: lo que se veía en pantalla ya no vale.
	ErrCambio = errors.New("juego: la partida cambió")
	// ErrRepetida indica que ese número ya se cantó.
	ErrRepetida = errors.New("juego: número ya cantado")
	// ErrSinBolas indica que no quedan números, o que no hay ninguno que anular.
	ErrSinBolas = errors.New("juego: sin números")
	// ErrConGanadores impide anular un número con ganadores ya anotados.
	ErrConGanadores = errors.New("juego: ya hay ganadores")
	// ErrIncompleto indica que al cartón le faltan números o que su tabla no se juega.
	ErrIncompleto = errors.New("juego: cartón incompleto")
	// ErrInvalido indica una tabla o un número fuera de rango.
	ErrInvalido = errors.New("juego: dato inválido")
)
