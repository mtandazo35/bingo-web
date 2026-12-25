package eventos

import (
	"strings"
	"testing"
)

const (
	llena = "1111111111110111111111111"
	// equis son las dos diagonales sin el centro.
	equis = "1000101010000000101010001"
)

func TestCartonRespetaColumnasFiguraYNoRepite(t *testing.T) {
	azar, err := nuevoAzar()
	if err != nil {
		t.Fatal(err)
	}
	for _, figura := range []string{llena, equis, llenaConCentro} {
		vistos := map[byte]bool{}
		for range 2000 {
			c := generarCarton(azar, figura)
			enCarton := map[byte]bool{}
			for i, n := range c {
				if conNumero := figura[i] == '1'; conNumero != (n != 0) {
					t.Fatalf("casilla %d = %d no respeta la figura %s", i, n, figura)
				}
				if n == 0 {
					continue
				}
				if min, max := byte(i%5*15+1), byte(i%5*15+15); n < min || n > max {
					t.Fatalf("casilla %d = %d fuera de %d-%d", i, n, min, max)
				}
				if enCarton[n] {
					t.Fatalf("número %d repetido en %v", n, c)
				}
				enCarton[n], vistos[n] = true, true
			}
		}
		// En 2000 cartones deben salir todos los números de las columnas que usa la figura.
		esperados := 0
		for _, k := range cantidades(figura) {
			if k > 0 {
				esperados += 15
			}
		}
		if len(vistos) != esperados {
			t.Errorf("figura %s: salieron %d números distintos, se esperaban %d", figura, len(vistos), esperados)
		}
	}
}

func TestHuellaIgnoraElOrdenDentroDeLaColumna(t *testing.T) {
	azar, _ := nuevoAzar()
	a := generarCarton(azar, llena)
	b := a
	b[0], b[5] = a[5], a[0]
	if a == b || a.huella() != b.huella() {
		t.Fatal("cambiar el orden en una columna no debe cambiar la huella")
	}
	b[0] = b[0]%15 + 1
	if a.huella() == b.huella() {
		t.Fatal("cambiar un número debe cambiar la huella")
	}
}

// Con números iguales, casi agotadas las combinaciones, sigue sin repetirse ninguna tabla entre hojas.
func TestGenerarHojaIgualSinRepetir(t *testing.T) {
	azar, _ := nuevoAzar()
	usadas, vistas := map[Carton]bool{}, map[Carton]bool{}
	figura := "1000010000100001000000000"
	for range 682 {
		h := generarHoja(azar, []string{figura, figura}, true, usadas)
		if h[0].numeros != h[1].numeros || h[0].repetida || !h[1].repetida {
			t.Fatalf("tablas = %+v", h)
		}
		if vistas[h[0].huella] {
			t.Fatal("dos hojas con los mismos números")
		}
		vistas[h[0].huella] = true
	}
}

func TestCabenHojas(t *testing.T) {
	cuatro := "1000010000100001000000000" // solo la columna B, sin el centro
	if combinaciones(cantidades(cuatro)) != 1365 {
		t.Fatalf("combinaciones = %d", combinaciones(cantidades(cuatro)))
	}
	casos := []struct {
		figuras []string
		iguales bool
		hojas   int
		caben   bool
	}{
		{[]string{cuatro}, false, 682, true}, {[]string{cuatro}, false, 683, false},
		{[]string{cuatro, cuatro}, false, 341, true}, {[]string{cuatro, cuatro}, false, 342, false},
		// Con números iguales las copias no gastan combinaciones.
		{[]string{cuatro, cuatro}, true, 682, true}, {[]string{cuatro, cuatro}, true, 683, false},
		{[]string{llena, equis}, false, MaxHojasPorEvento, true},
	}
	for _, c := range casos {
		if cabenHojas(c.figuras, c.iguales, c.hojas) != c.caben {
			t.Errorf("cabenHojas(%d figuras, %d) != %v", len(c.figuras), c.hojas, c.caben)
		}
	}
	if strings.Count(llena, "1") != 24 || strings.Count(equis, "1") != 8 {
		t.Fatal("figuras de prueba mal escritas")
	}
}
