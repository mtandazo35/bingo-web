package hojapdf

import (
	"bytes"
	"fmt"
	"regexp"
	"strconv"
	"testing"
)

func ejemplo(n int) []Hoja {
	c := make([]int, 25)
	for i := range c {
		c[i] = i%5*15 + i/5 + 1
	}
	h := Hoja{Numero: 1, Codigo: "ABCD2345"}
	for range n {
		h.Cartones = append(h.Cartones, c)
	}
	return []Hoja{h, h}
}

// La tabla xref debe apuntar exactamente al comienzo de cada objeto o los lectores estrictos rechazan el archivo.
func TestXrefApuntaACadaObjeto(t *testing.T) {
	d := Diseno{Titulo: "Bingo ñandú (año) \\ €", Color: "#1e3a5f", Premios: []string{"Uno"}, Fecha: "2027-01-02"}
	for _, n := range []int{1, 2, 4, 6} {
		pdf, err := Generar(d, ejemplo(n))
		if err != nil {
			t.Fatal(err)
		}
		entradas := regexp.MustCompile(`(\d{10}) 00000 n `).FindAllSubmatch(pdf, -1)
		if len(entradas) != 9 {
			t.Fatalf("objetos = %d", len(entradas))
		}
		for i, e := range entradas {
			pos, _ := strconv.Atoi(string(e[1]))
			if !bytes.HasPrefix(pdf[pos:], fmt.Appendf(nil, "%d 0 obj\n", i+1)) {
				t.Errorf("el objeto %d no está en %d", i+1, pos)
			}
		}
	}
}

func TestEntradaInvalida(t *testing.T) {
	if _, err := Generar(Diseno{Color: "#1e3a5f"}, nil); err == nil {
		t.Error("sin hojas debe fallar")
	}
	if _, err := Generar(Diseno{Color: "rojo"}, ejemplo(1)); err == nil {
		t.Error("un color inválido debe fallar")
	}
}

func TestAjustar(t *testing.T) {
	if s, tam := ajustar(negrita, 20, 6, 500, "Corto"); s != "Corto" || tam != 20 {
		t.Errorf("no debía cambiar: %q %v", s, tam)
	}
	s, tam := ajustar(negrita, 20, 6, 60, "Un texto larguísimo que no cabe de ninguna manera")
	if tam != 6 || medir(negrita, tam, s) > 60 {
		t.Errorf("no cabe: %q a %v", s, tam)
	}
}

func TestTituloLegibleConColorClaro(t *testing.T) {
	amarillo, _ := leerColor("#ffd400")
	marino, _ := leerColor("#1e3a5f")
	if amarillo.sobreBlanco() != negro || marino.sobreBlanco() != marino {
		t.Error("un color claro debe pasar a negro y uno oscuro quedarse igual")
	}
}

func TestCentroCabeYAprovechaLaCasilla(t *testing.T) {
	// Casilla de una hoja de 6 tablas, la más pequeña.
	const ancho, alto = 46.0, 26.0
	for _, s := range []string{"MAAT", "LIBRE", "Comité Ejemplo", "WWWWWWWWWWWWWWWW", "a b c d e f g h"} {
		lineas, tam := encajarCentro(s, ancho, alto)
		if float64(len(lineas))*tam*1.15 > alto {
			t.Errorf("%q no cabe a lo alto: %v a %v", s, lineas, tam)
		}
		for _, l := range lineas {
			if medir(negrita, tam, l) > ancho {
				t.Errorf("%q no cabe a lo ancho a %v", l, tam)
			}
		}
	}
	if _, tam := encajarCentro("MAAT", ancho, alto); tam < 12 {
		t.Errorf("un texto corto debe verse grande, salió a %v", tam)
	}
}
