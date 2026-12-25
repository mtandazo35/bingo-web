package eventos

import "errors"

var (
	// ErrNoExiste indica que el evento o la hoja no existe.
	ErrNoExiste = errors.New("eventos: no existe")
	// ErrConHojas indica que se quiso cambiar la forma de las tablas con hojas ya generadas.
	ErrConHojas = errors.New("eventos: ya tiene hojas generadas")
	// ErrArchivado indica una operación que exige restaurar antes el evento.
	ErrArchivado = errors.New("eventos: está archivado")
	// ErrActivo indica que hay que archivar el evento antes de eliminarlo.
	ErrActivo = errors.New("eventos: no está archivado")
	// ErrFiguraInsuficiente indica que las figuras no dan para tantos cartones distintos.
	ErrFiguraInsuficiente = errors.New("eventos: la figura no admite tantos cartones distintos")
)

// ErrValidacion lleva los errores por campo.
type ErrValidacion struct{ Campos map[string]string }

func (e *ErrValidacion) Error() string { return "eventos: datos inválidos" }
