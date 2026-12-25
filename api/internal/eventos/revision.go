package eventos

import "context"

const maxRepetidas = 50

// Repetida es una tabla con los mismos números que otra anterior.
type Repetida struct {
	Hoja      int `json:"hoja"`
	Tabla     int `json:"tabla"`
	OtraHoja  int `json:"otra_hoja"`
	OtraTabla int `json:"otra_tabla"`
}

// Revision es el resultado de comparar entre sí todas las tablas generadas.
type Revision struct {
	Hojas  int `json:"hojas"`
	Tablas int `json:"tablas"`
	// Copias son las que repiten a propósito otra tabla de su misma hoja (números iguales).
	Copias int `json:"copias"`
	// Repetidas y MalFormadas deberían ser siempre 0. Lista lleva como mucho maxRepetidas.
	Repetidas   int        `json:"repetidas"`
	MalFormadas int        `json:"mal_formadas"`
	Lista       []Repetida `json:"lista"`
}

// Revisar vuelve a comparar todas las tablas del evento a partir de sus números, sin fiarse de lo que se guardó al
// generarlas. Los mismos números en otro orden dentro de la columna también son una repetición.
func (s *Service) Revisar(ctx context.Context, id int64) (Revision, error) {
	r := Revision{Lista: []Repetida{}}
	e, err := s.Leer(ctx, id)
	if err != nil {
		return r, err
	}
	filas, err := s.db.QueryContext(ctx, sqlRevisar, id)
	if err != nil {
		return r, err
	}
	defer filas.Close()
	type sitio struct{ hoja, tabla int }
	vistas := map[Carton]sitio{}
	hoja := 0
	for filas.Next() {
		var x sitio
		var b []byte
		if err := filas.Scan(&x.hoja, &x.tabla, &b); err != nil {
			return r, err
		}
		if x.hoja != hoja {
			hoja = x.hoja
			r.Hojas++
		}
		r.Tablas++
		c := Carton(b)
		if x.tabla > len(e.Figuras) || !c.bienFormado(e.Figuras[x.tabla-1]) {
			r.MalFormadas++
		}
		otra, repetida := vistas[c.huella()]
		switch {
		case !repetida:
			vistas[c.huella()] = x
		case e.NumerosIguales && otra.hoja == x.hoja:
			r.Copias++
		default:
			r.Repetidas++
			if len(r.Lista) < maxRepetidas {
				r.Lista = append(r.Lista, Repetida{Hoja: x.hoja, Tabla: x.tabla, OtraHoja: otra.hoja, OtraTabla: otra.tabla})
			}
		}
	}
	return r, filas.Err()
}

// bienFormado comprueba que haya número justo donde manda la figura, en el rango de su columna y sin repetir.
func (c Carton) bienFormado(figura string) bool {
	vistos := map[byte]bool{}
	for i, n := range c {
		if (n != 0) != (figura[i] == '1') {
			return false
		}
		if n != 0 && (int(n-1)/numerosPorColumna != i%5 || vistos[n]) {
			return false
		}
		vistos[n] = true
	}
	return true
}
