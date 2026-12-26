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
	// Terminado indica que quien dirige dio el bingo por acabado: no se empiezan más partidas.
	Terminado bool `json:"terminado"`
	// SinRotulo indica que cada hoja es una sola tabla para el público (eventos.Encabezado).
	SinRotulo   bool `json:"sin_rotulo"`
	Hojas       int  `json:"hojas"`
	PrimeraHoja int  `json:"primera_hoja"`
	UltimaHoja  int  `json:"ultima_hoja"`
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
	ID     int64 `json:"id"`
	Numero int   `json:"numero"`
	// Modalidad es con qué se gana (modalidad.go).
	Modalidad string `json:"modalidad"`
	// Sigue es con qué se continúa el bingo loco si nadie tuvo los cinco primeros números; vacía en las demás.
	Sigue string `json:"sigue"`
	// Tablas son las que se juegan a la vez, en orden. Solo entran las hojas de HojaDesde a HojaHasta.
	Tablas    []int      `json:"tablas"`
	HojaDesde int        `json:"hoja_desde"`
	HojaHasta int        `json:"hoja_hasta"`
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

// Completos resume los cartones que ya completaron su figura entre las hojas que entran en la partida.
type Completos struct {
	Total int `json:"total"`
	AUno  int `json:"a_uno"`
	// Faltan son los números que le quedan al cartón más cercano a ganar, y Cercanos, cuántos están igual que él.
	Faltan   int       `json:"faltan"`
	Cercanos int       `json:"cercanos"`
	Hojas    []Ganador `json:"hojas"`
}

// Tabla es un cartón de la hoja comprobada.
type Tabla struct {
	Tabla   int   `json:"tabla"`
	Numeros []int `json:"numeros"`
	// Faltan son los números que espera y Quedan, cuántos le hacen falta: en el bingo loco le sirve cualquiera.
	Faltan []int `json:"faltan"`
	Quedan int   `json:"quedan"`
	// Bola es la que lo completó; 0 si todavía le falta alguna.
	Bola    int  `json:"bola"`
	Ganador bool `json:"ganador"`
}

// Comprobacion es una hoja del bingo con sus tablas en juego. EnJuego es falso si la hoja no entra en la partida.
type Comprobacion struct {
	Hoja    int     `json:"hoja"`
	Codigo  string  `json:"codigo"`
	EnJuego bool    `json:"en_juego"`
	Tablas  []Tabla `json:"tablas"`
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
	// ErrTerminado indica que el bingo se dio por terminado.
	ErrTerminado = errors.New("juego: bingo terminado")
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
	// ErrIncompleto indica que al cartón le faltan números o que su tabla o su hoja no se juega.
	ErrIncompleto = errors.New("juego: cartón incompleto")
	// ErrRango indica que las hojas pedidas no están entre las generadas.
	ErrRango = errors.New("juego: rango de hojas inválido")
	// ErrModalidad indica que con las casillas de una tabla elegida no se puede ganar en esa modalidad.
	ErrModalidad = errors.New("juego: modalidad que no se puede jugar")
	// ErrInvalido indica una tabla o un número fuera de rango.
	ErrInvalido = errors.New("juego: dato inválido")
)
