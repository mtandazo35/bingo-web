package eventos

import (
	"context"
	"strings"
)

const sqlExisteTitulo = `SELECT EXISTS (SELECT 1 FROM eventos WHERE titulo = $1)`

// Figuras de las plantillas (las mismas de la lista de la web, figuras.ts).
const (
	figuraLlena = "1111111111110111111111111"
	figuraO     = "1111110001100011000111111"
	figuraX     = "1000101010000000101010001"
)

// plantillas son los bingos con los que empieza una instalación nueva: se editan o se duplican como cualquier otro.
// Van sin fecha, lugar ni organizador, que son de cada bingo. La última es la primera de la lista.
func plantillas() []Entrada {
	premios := []string{"Primera quina: canasta de víveres", "Segunda quina: premio sorpresa", "Letra X: licuadora",
		"Letra O: olla arrocera", "Tabla llena: ventilador"}
	nueva := func(titulo, subtitulo, color string, premios []string, figuras ...string) Entrada {
		return Entrada{Titulo: titulo, Subtitulo: subtitulo, Valor: "$ 2,00", Nota: "Traer lápiz", Color: color,
			Premios: premios, TablasPorHoja: len(figuras), Figuras: figuras, NumeroInicial: 1}
	}
	sinLibre := strings.Repeat("1", Casillas)
	return []Entrada{
		nueva("Bingo de una tabla", "Tabla llena", "#ffd400", premios[4:], figuraLlena),
		nueva("Bingo de seis tablas", "A beneficio del barrio", "#ffd400", premios,
			figuraLlena, figuraLlena, figuraX, figuraO, figuraLlena, figuraLlena),
		nueva("Bingo sin casilla libre", "Con número en el centro", "#1e3a5f", premios[4:], sinLibre, sinLibre, sinLibre, sinLibre),
		nueva("Bingo Familiar", "", "#ffffff", nil, figuraLlena, figuraLlena, figuraLlena, figuraLlena),
		nueva("Gran Bingo Navideño", "Pro mejoras de la cancha", "#ffffff", []string{"Sorpresas"},
			figuraX, figuraLlena, figuraLlena, figuraLlena),
		nueva("Gran Bingo Solidario", "A beneficio de la cancha del barrio", "#1e3a5f", premios,
			figuraLlena, figuraLlena, figuraX, figuraO),
	}
}

// CrearPlantillas carga los bingos de ejemplo que falten, por título, y dice cuántos creó. No toca los que ya hay.
func (s *Service) CrearPlantillas(ctx context.Context) (int, error) {
	creadas := 0
	for _, p := range plantillas() {
		var existe bool
		if err := s.db.QueryRowContext(ctx, sqlExisteTitulo, p.Titulo).Scan(&existe); err != nil {
			return creadas, err
		}
		if existe {
			continue
		}
		if _, err := s.Crear(ctx, Actor{}, p); err != nil {
			return creadas, err
		}
		creadas++
	}
	return creadas, nil
}
