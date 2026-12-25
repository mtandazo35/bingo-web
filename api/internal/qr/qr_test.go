package qr

import (
	"bytes"
	"errors"
	"fmt"
	"strings"
	"testing"
)

// leer deshace la codificación con otra lógica: lee el formato, quita la máscara, recoge los bits y comprueba la corrección.
func leer(t *testing.T, m [][]bool) string {
	t.Helper()
	n := len(m)
	v := (n - 17) / 4
	formato := 0
	for i, p := range [][2]int{{0, 8}, {1, 8}, {2, 8}, {3, 8}, {4, 8}} { // bits 14 a 10: corrección y máscara
		if m[p[1]][p[0]] {
			formato |= 1 << (4 - i)
		}
	}
	formato ^= 0x5412 >> 10
	if formato>>3 != 0 {
		t.Fatalf("la corrección no es M: %05b", formato)
	}
	copia := nueva(v)
	for y := range n {
		for x := range n {
			if !copia.fn[y][x] {
				copia.negro[y][x] = m[y][x]
			}
		}
	}
	copia.mascara(formato & 7)
	var bits []byte
	for x, arriba := n-1, true; x > 0; x, arriba = x-2, !arriba {
		if x == 6 {
			x--
		}
		for i := range n {
			y := i
			if arriba {
				y = n - 1 - i
			}
			for _, c := range []int{x, x - 1} {
				if !copia.fn[y][c] {
					bits = append(bits, map[bool]byte{true: 1}[copia.negro[y][c]])
				}
			}
		}
	}
	c := versiones[v-1]
	todos := make([]byte, c.datos+c.correccion*c.bloques)
	for i := range todos {
		for _, b := range bits[i*8 : i*8+8] {
			todos[i] = todos[i]<<1 | b
		}
	}
	var datos []byte
	for b := range c.bloques {
		var bloque []byte
		for i := b; i < len(todos); i += c.bloques {
			bloque = append(bloque, todos[i])
		}
		// Un bloque válido se anula en las raíces del generador.
		raiz := byte(1)
		for range c.correccion {
			var suma byte
			for _, x := range bloque {
				suma = por(suma, raiz) ^ x
			}
			if suma != 0 {
				t.Fatal("la corrección no cuadra")
			}
			raiz = por(raiz, 2)
		}
		datos = append(datos, bloque[:c.datos/c.bloques]...)
	}
	if datos[0]>>4 != 4 {
		t.Fatal("no es modo byte")
	}
	var texto bytes.Buffer
	for i := range int(datos[0]<<4 | datos[1]>>4) {
		texto.WriteByte(datos[i+1]<<4 | datos[i+2]>>4)
	}
	return texto.String()
}

func TestIdaYVueltaEnTodosLosLargos(t *testing.T) {
	for n := range MaxBytes + 1 {
		texto := strings.Repeat("https://bingo.ejemplo.test/ñ?hoja=ABCD2345&", 4)[:n]
		m, err := Codificar(texto)
		if err != nil {
			t.Fatal(err)
		}
		if got := leer(t, m); got != texto {
			t.Fatalf("largo %d: %q", n, got)
		}
	}
	if _, err := Codificar(strings.Repeat("a", MaxBytes+1)); !errors.Is(err, ErrLargo) {
		t.Fatalf("un texto largo debe fallar: %v", err)
	}
}

func TestLadoPorLargo(t *testing.T) {
	for largo, lado := range map[int]int{0: 21, 14: 21, 15: 25, 26: 25, 42: 29, 62: 33, 84: 37, 85: 41, 106: 41} {
		if m, _ := Codificar(strings.Repeat("a", largo)); len(m) != lado {
			t.Errorf("largo %d: lado %d, se esperaba %d", largo, len(m), lado)
		}
	}
}

func ExampleCodificar() {
	m, _ := Codificar("MAAT")
	for _, fila := range m[:7] { // los dos patrones de búsqueda de arriba
		for x, negro := range fila {
			if x < 7 || x > 13 {
				fmt.Print(map[bool]string{true: "#", false: "."}[negro])
			}
		}
		fmt.Println()
	}
	// Output:
	// ##############
	// #.....##.....#
	// #.###.##.###.#
	// #.###.##.###.#
	// #.###.##.###.#
	// #.....##.....#
	// ##############
}
