// Package qr codifica textos cortos en códigos QR (modo byte, corrección M, versiones 1 a 6), sin dependencias.
package qr

import "errors"

// MaxBytes es el texto más largo que cabe.
const MaxBytes = 106

// ErrLargo indica que el texto no cabe en la versión más grande admitida.
var ErrLargo = errors.New("qr: el texto es demasiado largo")

// versiones con corrección M: bytes de datos en total, bytes de corrección por bloque y bloques (todos iguales).
var versiones = [...]struct{ datos, correccion, bloques int }{
	{16, 10, 1}, {28, 16, 1}, {44, 26, 1}, {64, 18, 2}, {86, 24, 2}, {108, 16, 4},
}

type matriz struct {
	lado      int
	negro, fn [][]bool // fn marca los módulos fijos, que no llevan datos ni máscara
}

// Codificar devuelve los módulos por filas (true = negro), sin el margen blanco: quien dibuja deja 4 módulos.
func Codificar(texto string) ([][]bool, error) {
	v := 0
	for v < len(versiones) && len(texto) > versiones[v].datos-2 {
		v++
	}
	if v == len(versiones) {
		return nil, ErrLargo
	}
	m := nueva(v + 1)
	m.colocar(palabras(texto, v))
	mejor, menor := 0, -1
	for i := range 8 {
		m.mascara(i)
		m.formato(i)
		if p := m.penalizacion(); menor < 0 || p < menor {
			mejor, menor = i, p
		}
		m.mascara(i) // aplicarla dos veces la quita
	}
	m.mascara(mejor)
	m.formato(mejor)
	return m.negro, nil
}

// palabras arma los bytes de datos, les añade la corrección y los intercala por bloques.
func palabras(texto string, v int) []byte {
	c := versiones[v]
	// 0100 (modo byte), 8 bits de largo, el texto y 0000: todo queda corrido medio byte.
	datos := make([]byte, 0, c.datos)
	previo := byte(0x4)
	for _, b := range append([]byte{byte(len(texto))}, texto...) {
		datos = append(datos, previo<<4|b>>4)
		previo = b & 0xf
	}
	datos = append(datos, previo<<4)
	for relleno := byte(0xEC); len(datos) < c.datos; relleno ^= 0xEC ^ 0x11 {
		datos = append(datos, relleno)
	}
	largo := c.datos / c.bloques
	divisor := generador(c.correccion)
	var salida, correccion []byte
	for i := range largo {
		for b := range c.bloques {
			salida = append(salida, datos[b*largo+i])
		}
	}
	restos := make([][]byte, c.bloques)
	for b := range restos {
		restos[b] = resto(datos[b*largo:(b+1)*largo], divisor)
	}
	for i := range c.correccion {
		for _, r := range restos {
			correccion = append(correccion, r[i])
		}
	}
	return append(salida, correccion...)
}

// por multiplica en GF(256) con el polinomio 0x11D.
func por(a, b byte) byte {
	z := 0
	for i := 7; i >= 0; i-- {
		z = z<<1 ^ z>>7*0x11D
		z ^= int(b>>i&1) * int(a)
	}
	return byte(z)
}

func generador(grado int) []byte {
	g := make([]byte, grado)
	g[grado-1] = 1
	raiz := byte(1)
	for range grado {
		for j := range g {
			g[j] = por(g[j], raiz)
			if j+1 < grado {
				g[j] ^= g[j+1]
			}
		}
		raiz = por(raiz, 2)
	}
	return g
}

func resto(datos, divisor []byte) []byte {
	r := make([]byte, len(divisor))
	for _, d := range datos {
		factor := d ^ r[0]
		copy(r, r[1:])
		r[len(r)-1] = 0
		for i, x := range divisor {
			r[i] ^= por(x, factor)
		}
	}
	return r
}

func nueva(version int) *matriz {
	n := 17 + 4*version
	m := &matriz{lado: n, negro: make([][]bool, n), fn: make([][]bool, n)}
	for y := range n {
		m.negro[y], m.fn[y] = make([]bool, n), make([]bool, n)
	}
	for i := range n {
		m.fijar(6, i, i%2 == 0)
		m.fijar(i, 6, i%2 == 0)
	}
	for _, c := range [][2]int{{3, 3}, {n - 4, 3}, {3, n - 4}} {
		for dy := -4; dy <= 4; dy++ {
			for dx := -4; dx <= 4; dx++ {
				if x, y := c[0]+dx, c[1]+dy; x >= 0 && x < n && y >= 0 && y < n {
					d := max(dx, -dx, dy, -dy)
					m.fijar(x, y, d != 2 && d != 4)
				}
			}
		}
	}
	if version > 1 {
		for dy := -2; dy <= 2; dy++ {
			for dx := -2; dx <= 2; dx++ {
				m.fijar(n-7+dx, n-7+dy, max(dx, -dx, dy, -dy) != 1)
			}
		}
	}
	m.formato(0) // reserva su sitio
	return m
}

func (m *matriz) fijar(x, y int, negro bool) { m.negro[y][x], m.fn[y][x] = negro, true }

// formato escribe las dos copias de la corrección (M = 00) y la máscara.
func (m *matriz) formato(mascara int) {
	r := mascara
	for range 10 {
		r = r<<1 ^ r>>9*0x537
	}
	bits := (mascara<<10 | r) ^ 0x5412
	bit := func(i int) bool { return bits>>i&1 == 1 }
	for i := range 6 {
		m.fijar(8, i, bit(i))
	}
	m.fijar(8, 7, bit(6))
	m.fijar(8, 8, bit(7))
	m.fijar(7, 8, bit(8))
	for i := 9; i < 15; i++ {
		m.fijar(14-i, 8, bit(i))
	}
	for i := range 8 {
		m.fijar(m.lado-1-i, 8, bit(i))
	}
	for i := 8; i < 15; i++ {
		m.fijar(8, m.lado-15+i, bit(i))
	}
	m.fijar(8, m.lado-8, true)
}

// colocar reparte los bits en zigzag, de dos en dos columnas desde la derecha.
func (m *matriz) colocar(datos []byte) {
	i := 0
	for derecha := m.lado - 1; derecha >= 1; derecha -= 2 {
		if derecha == 6 {
			derecha = 5
		}
		for v := range m.lado {
			y := v
			if (derecha+1)&2 == 0 {
				y = m.lado - 1 - v
			}
			for _, x := range [2]int{derecha, derecha - 1} {
				if !m.fn[y][x] && i < len(datos)*8 {
					m.negro[y][x] = datos[i/8]>>(7-i%8)&1 == 1
					i++
				}
			}
		}
	}
}

func (m *matriz) mascara(n int) {
	for y := range m.lado {
		for x := range m.lado {
			var invierte bool
			switch n {
			case 0:
				invierte = (x+y)%2 == 0
			case 1:
				invierte = y%2 == 0
			case 2:
				invierte = x%3 == 0
			case 3:
				invierte = (x+y)%3 == 0
			case 4:
				invierte = (x/3+y/2)%2 == 0
			case 5:
				invierte = x*y%2+x*y%3 == 0
			case 6:
				invierte = (x*y%2+x*y%3)%2 == 0
			default:
				invierte = ((x+y)%2+x*y%3)%2 == 0
			}
			if invierte && !m.fn[y][x] {
				m.negro[y][x] = !m.negro[y][x]
			}
		}
	}
}

// penalizacion mide lo difícil de leer: rachas, bloques de 2 x 2, falsos patrones de búsqueda y desequilibrio.
func (m *matriz) penalizacion() int {
	total, negros := 0, 0
	for a := range m.lado {
		for _, leer := range []func(int) bool{
			func(b int) bool { return m.negro[a][b] },
			func(b int) bool { return m.negro[b][a] },
		} {
			racha, ventana := 0, 0
			for b := range m.lado {
				if b > 0 && leer(b) == leer(b-1) {
					racha++
				} else {
					racha = 1
				}
				if racha == 5 {
					total += 3
				} else if racha > 5 {
					total++
				}
				ventana = ventana << 1 & 0x7FF
				if leer(b) {
					ventana |= 1
				}
				if b >= 10 && (ventana == 0x5D0 || ventana == 0x05D) {
					total += 40
				}
			}
		}
		for b := range m.lado {
			c := m.negro[a][b]
			if c {
				negros++
			}
			if a > 0 && b > 0 && c == m.negro[a-1][b] && c == m.negro[a][b-1] && c == m.negro[a-1][b-1] {
				total += 3
			}
		}
	}
	desvio := negros*100/(m.lado*m.lado) - 50
	return total + max(desvio, -desvio)/5*10
}
