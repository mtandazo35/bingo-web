package eventos

import "testing"

func TestTextoQR(t *testing.T) {
	hoja := Hoja{Numero: 3, Codigo: "ABCD2345"}
	for _, c := range []struct {
		direccion string
		evento    int64
		hoja      Hoja
		texto     string
	}{
		{"https://bingo.ejemplo.test", 7, hoja, "https://bingo.ejemplo.test/eventos/7/juego?hoja=ABCD2345"},
		{"", 7, hoja, "ABCD2345"},
		{"https://bingo.ejemplo.test", 7, Hoja{Codigo: "MUESTRA"}, "MUESTRA"},
		{"https://un-nombre-larguisimo-para-un-bingo.ejemplo.test/bingos", 9_000_000_000_000_000_000, hoja, "ABCD2345"},
	} {
		if got := textoQR(c.direccion, c.evento, c.hoja); got != c.texto {
			t.Errorf("textoQR(%q) = %q, se esperaba %q", c.direccion, got, c.texto)
		}
	}
}
