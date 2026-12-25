package eventos

import (
	crand "crypto/rand"
	"math/rand/v2"
	"slices"
)

const (
	// Casillas es la cantidad de casillas de una tabla de bingo (5 x 5, por filas).
	Casillas = 25
	// numerosPorColumna: B 1-15, I 16-30, N 31-45, G 46-60 y O 61-75.
	numerosPorColumna = 15
	// alfabetoCodigo no lleva letras ni cifras que se confundan al leerlas en papel (0/O, 1/I/L).
	alfabetoCodigo = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
	largoCodigo    = 8
)

// llenaConCentro lleva número en las 25 casillas.
const llenaConCentro = "1111111111111111111111111"

// Carton son los números de una tabla, por filas; 0 es una casilla sin número (el centro libre, por ejemplo).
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
			if figura[i] == '1' {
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
		if figura[i] == '1' {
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
func cabenHojas(figuras []string, iguales bool, hojas int) bool {
	if iguales {
		// Las tablas con la misma figura son copias: cuentan una vez.
		figuras = slices.Compact(slices.Sorted(slices.Values(figuras)))
	}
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

// tablaNueva es un cartón listo para guardar. repetida marca la copia de otra tabla de la misma hoja.
type tablaNueva struct {
	numeros, huella Carton
	repetida        bool
}

// generarHoja genera las tablas de una hoja. Con iguales, todas salen de los mismos 25 números y cada figura enseña
// los suyos; ninguna puede coincidir con una tabla de otra hoja.
func generarHoja(azar *rand.Rand, figuras []string, iguales bool, usadas map[Carton]bool) []tablaNueva {
	tablas := make([]tablaNueva, len(figuras))
	if !iguales {
		for i, f := range figuras {
			tablas[i].numeros, tablas[i].huella = generarUnico(azar, f, usadas)
		}
		return tablas
	}
otra:
	for {
		base := generarCarton(azar, llenaConCentro)
		propias := map[Carton]bool{}
		for i, f := range figuras {
			c := base
			for j := range c {
				if f[j] != '1' {
					c[j] = 0
				}
			}
			h := c.huella()
			if usadas[h] {
				continue otra
			}
			tablas[i] = tablaNueva{numeros: c, huella: h, repetida: propias[h]}
			propias[h] = true
		}
		for h := range propias {
			usadas[h] = true
		}
		return tablas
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
