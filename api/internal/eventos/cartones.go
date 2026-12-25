package eventos

import (
	crand "crypto/rand"
	"math/rand/v2"
	"slices"
)

const (
	// Casillas es la cantidad de casillas de una tabla de bingo (5 x 5, por filas).
	Casillas = 25
	// CasillaCentral es la posición libre del centro.
	CasillaCentral = 12
	// numerosPorColumna: B 1-15, I 16-30, N 31-45, G 46-60 y O 61-75.
	numerosPorColumna = 15
	// alfabetoCodigo no lleva letras ni cifras que se confundan al leerlas en papel (0/O, 1/I/L).
	alfabetoCodigo = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
	largoCodigo    = 8
)

// Carton son los números de una tabla, por filas; 0 es una casilla sin número.
type Carton [Casillas]byte

// nuevoAzar devuelve un generador sembrado con azar criptográfico: las series no se pueden repetir ni adivinar.
func nuevoAzar() (*rand.Rand, error) {
	var semilla [32]byte
	if _, err := crand.Read(semilla[:]); err != nil {
		return nil, err
	}
	return rand.New(rand.NewChaCha8(semilla)), nil
}

// generarCarton pone un número al azar en cada casilla de la figura, sin repetir dentro de la columna.
func generarCarton(azar *rand.Rand, figura string) Carton {
	var c Carton
	for col := range 5 {
		orden := azar.Perm(numerosPorColumna)
		for fila := range 5 {
			i := fila*5 + col
			if i != CasillaCentral && figura[i] == '1' {
				c[i] = byte(col*numerosPorColumna + 1 + orden[fila])
			}
		}
	}
	return c
}

// huella ordena los números dentro de cada columna: identifica el conjunto de números del cartón.
func (c Carton) huella() Carton {
	var h Carton
	for col := range 5 {
		var columna [5]byte
		for fila := range 5 {
			columna[fila] = c[fila*5+col]
		}
		slices.Sort(columna[:])
		copy(h[col*5:], columna[:])
	}
	return h
}

// cantidades cuenta las casillas con número de cada columna de una figura.
func cantidades(figura string) [5]int {
	var n [5]int
	for i := range Casillas {
		if i != CasillaCentral && figura[i] == '1' {
			n[i%5]++
		}
	}
	return n
}

// combinaciones dice cuántos cartones distintos admite un reparto de casillas por columna.
func combinaciones(n [5]int) int64 {
	porColumna := [6]int64{1, 15, 105, 455, 1365, 3003}
	total := int64(1)
	for _, k := range n {
		total *= porColumna[k]
	}
	return total
}

// cabenHojas comprueba que las figuras admitan esa cantidad TOTAL de hojas sin repetir cartones. Solo se usa hasta
// la mitad de las combinaciones, para que buscar uno libre al azar sea siempre rápido.
func cabenHojas(figuras []string, hojas int) bool {
	usos := map[[5]int]int64{}
	for _, f := range figuras {
		usos[cantidades(f)] += int64(hojas)
	}
	for reparto, necesarios := range usos {
		if necesarios > combinaciones(reparto)/2 {
			return false
		}
	}
	return true
}

// generarUnico genera un cartón cuya huella no esté en usadas y la anota.
func generarUnico(azar *rand.Rand, figura string, usadas map[Carton]bool) (Carton, Carton) {
	for {
		c := generarCarton(azar, figura)
		h := c.huella()
		if !usadas[h] {
			usadas[h] = true
			return c, h
		}
	}
}

// generarCodigo devuelve un código al azar que no esté en usados y lo anota.
func generarCodigo(azar *rand.Rand, usados map[string]bool) string {
	for {
		b := make([]byte, largoCodigo)
		for i := range b {
			b[i] = alfabetoCodigo[azar.IntN(len(alfabetoCodigo))]
		}
		if s := string(b); !usados[s] {
			usados[s] = true
			return s
		}
	}
}
