package juego

import "slices"

// Modalidades: con qué se gana una jugada.
const (
	// Llena pide todos los números impresos: la tabla entera o la figura que lleve (una X, una O…).
	Llena = "llena"
	// Quina pide cinco números en línea: horizontal, vertical o diagonal. El centro libre no cuenta: su línea no vale.
	Quina = "quina"
	// Cruz pide la fila y la columna del centro; si el centro es libre, sus otros ocho números.
	Cruz = "cruz"
	// Loco lo gana quien tenga los cinco primeros números que salgan, estén donde estén; si nadie, se sigue con Quina o Llena.
	Loco = "loco"

	numerosDelLoco = 5
	centro         = 12
)

// lineas son las casillas de cada forma de ganar; basta con una.
var lineas = map[string][][]int{Quina: quinas(), Cruz: {{2, 7, 10, 11, 12, 13, 14, 17, 22}}}

func quinas() [][]int {
	r := [][]int{{0, 6, 12, 18, 24}, {4, 8, 12, 16, 20}}
	for i := range 5 {
		r = append(r, []int{i * 5, i*5 + 1, i*5 + 2, i*5 + 3, i*5 + 4}, []int{i, i + 5, i + 10, i + 15, i + 20})
	}
	return r
}

// completa dice si una línea se puede jugar: todas sus casillas llevan número. Solo la cruz admite el centro libre.
func completa(modalidad string, linea []int, tieneNumero func(int) bool) bool {
	return !slices.ContainsFunc(linea, func(i int) bool { return !tieneNumero(i) && (modalidad != Cruz || i != centro) })
}

// seJuega dice si una tabla con esa figura puede ganar en la modalidad.
func seJuega(modalidad, figura string) bool {
	tiene := func(i int) bool { return figura[i] == '1' }
	switch modalidad {
	case Llena:
		return true
	case Loco:
		n := 0
		for i := range figura {
			if tiene(i) {
				n++
			}
		}
		return n >= numerosDelLoco
	}
	return slices.ContainsFunc(lineas[modalidad], func(l []int) bool { return completa(modalidad, l, tiene) })
}

// revision es cómo va un cartón. Quedan 0 = ganó, con la bola número Bola.
type revision struct {
	// Faltan son los números que espera; en Quina, los de su línea más cercana, y mientras pueda ganar el Loco, todos los
	// que no han salido.
	Faltan []int
	Quedan int
	Bola   int
}

// revisar dice cómo va un cartón en la modalidad; sigue es con qué continúa el Loco.
func (o *orden) revisar(modalidad, sigue string, numeros []byte) revision {
	if modalidad == Loco {
		return o.revisarLoco(sigue, numeros)
	}
	if modalidad == Llena {
		todas := make([]int, len(numeros))
		for i := range todas {
			todas[i] = i
		}
		return o.revisarLinea(todas, numeros)
	}
	var mejor *revision
	for _, l := range lineas[modalidad] {
		if !completa(modalidad, l, func(i int) bool { return numeros[i] != 0 }) {
			continue
		}
		// Entre dos líneas hechas gana la que se completó antes.
		if r := o.revisarLinea(l, numeros); mejor == nil || r.Quedan < mejor.Quedan || r.Quedan == 0 && r.Bola < mejor.Bola {
			mejor = &r
		}
	}
	if mejor == nil {
		// No pasa: Abrir solo admite tablas que se pueden jugar. Si pasara, no gana nunca.
		return revision{Faltan: []int{}, Quedan: MaxBola}
	}
	return *mejor
}

func (o *orden) revisarLinea(casillas []int, numeros []byte) revision {
	r := revision{Faltan: []int{}}
	for _, i := range casillas {
		n := numeros[i]
		if n == 0 {
			continue
		}
		if o[n] == 0 {
			r.Faltan = append(r.Faltan, int(n))
		}
		r.Bola = max(r.Bola, o[n])
	}
	if r.Quedan = len(r.Faltan); r.Quedan > 0 {
		r.Bola = 0
	}
	return r
}

// revisarLoco: gana quien lleve los cinco primeros números que salieron. Al cartón que ya no puede, o si nadie los tuvo,
// le vale la modalidad con la que se sigue; nunca se completa antes de la quinta bola.
func (o *orden) revisarLoco(sigue string, numeros []byte) revision {
	r := revision{Faltan: []int{}}
	salieron, lleva := 0, 0
	for _, i := range o {
		if i > 0 && i <= numerosDelLoco {
			salieron++
		}
	}
	for _, n := range numeros {
		switch {
		case n == 0:
		case o[n] == 0:
			r.Faltan = append(r.Faltan, int(n))
		case o[n] <= numerosDelLoco:
			lleva++
		}
	}
	switch {
	case lleva == numerosDelLoco:
		return revision{Faltan: []int{}, Bola: numerosDelLoco}
	case lleva == salieron && salieron < numerosDelLoco:
		r.Quedan = numerosDelLoco - lleva
		return r
	case sigue == "":
		// Jugadas de antes de esta regla.
		sigue = Quina
	}
	return o.revisar(sigue, "", numeros)
}
