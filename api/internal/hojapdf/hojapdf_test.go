package hojapdf

import (
	"bytes"
	"fmt"
	"image"
	"image/jpeg"
	"image/png"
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
	d := Diseno{Titulo: "Bingo ñandú (año) \\ €", Color: "#1e3a5f", Premios: []string{"Uno"}, Fecha: "2027-01-02",
		Encabezado: Encabezado{Textos: true, Fondo: "#ffd400", TituloTamano: "grande", SubtituloTamano: "normal", OrganizadorTamano: "normal"},
		Imagenes: []Imagen{{Datos: imagen(t, false), Lugar: "izquierda", Tamano: "normal"}, {Datos: imagen(t, true), Lugar: "tabla", Tamano: "chico"},
			{Datos: imagen(t, true), Lugar: "completo", Tamano: "grande"}}}
	for _, n := range []int{1, 2, 4, 6} {
		pdf, err := Generar(d, ejemplo(n))
		if err != nil {
			t.Fatal(err)
		}
		entradas := regexp.MustCompile(`(\d{10}) 00000 n `).FindAllSubmatch(pdf, -1)
		if len(entradas) != 13 {
			t.Fatalf("objetos = %d", len(entradas))
		}
		for i, e := range entradas {
			// 4 fijos, 1 del JPEG, 2 de cada PNG y 2 por hoja.
			pos, _ := strconv.Atoi(string(e[1]))
			if !bytes.HasPrefix(pdf[pos:], fmt.Appendf(nil, "%d 0 obj\n", i+1)) {
				t.Errorf("el objeto %d no está en %d", i+1, pos)
			}
		}
	}
}

// imagen es un JPEG o, con transparencia, un PNG.
func imagen(t *testing.T, transparente bool) []byte {
	t.Helper()
	m := image.NewNRGBA(image.Rect(0, 0, 30, 10))
	for i := range m.Pix {
		m.Pix[i] = 200
	}
	var b bytes.Buffer
	var err error
	if transparente {
		err = png.Encode(&b, m)
	} else {
		err = jpeg.Encode(&b, m, nil)
	}
	if err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

// Los hijos de /Pages deben ser las páginas, cuantas imágenes haya delante.
func TestLasPaginasSonLasPaginas(t *testing.T) {
	pdf, err := Generar(Diseno{Titulo: "x", Color: "#1e3a5f", Imagenes: []Imagen{{Datos: imagen(t, true), Lugar: "derecha", Tamano: "normal"}}}, ejemplo(1))
	if err != nil {
		t.Fatal(err)
	}
	hijos := regexp.MustCompile(`/Kids \[(\d+) 0 R (\d+) 0 R \]`).FindSubmatch(pdf)
	if hijos == nil {
		t.Fatal("sin /Kids")
	}
	for _, n := range hijos[1:] {
		if !bytes.Contains(pdf, fmt.Appendf(nil, "\n%s 0 obj\n<</Type /Page ", n)) {
			t.Errorf("el objeto %s no es una página", n)
		}
	}
}

func TestLasImagenesNoSeSalenDeSuSitio(t *testing.T) {
	fotos, err := preparar([]Imagen{{Datos: imagen(t, false), Tamano: "grande"}, {Datos: imagen(t, true), Tamano: "grande"}, {Datos: imagen(t, false), Tamano: "chico"}})
	if err != nil {
		t.Fatal(err)
	}
	r := enFila(fotos, altosLado, 1.45, 100)
	if r.w > 100.01 {
		t.Errorf("la fila mide %v y solo hay 100", r.w)
	}
	for _, f := range fotos {
		if p := f.dw / f.dh; p < 2.99 || p > 3.01 {
			t.Errorf("imagen deformada: %v", p)
		}
	}
	if _, err := Generar(Diseno{Color: "#1e3a5f", Imagenes: []Imagen{{Datos: []byte("<svg/>")}}}, ejemplo(1)); err == nil {
		t.Error("una imagen ilegible debe fallar")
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

func TestLasLineasDeLaTablaSonSiempreNegras(t *testing.T) {
	for _, color := range []string{"#ffffff", "#ffd400", "#1e3a5f"} {
		c, err := leerColor(color)
		if err != nil {
			t.Fatal(err)
		}
		var l lienzo
		dibujarTabla(&l, "", make([]int, Casillas), c, nil, 0, 0, 200, 240)
		if total, negras := bytes.Count(l.Bytes(), []byte(" RG ")), bytes.Count(l.Bytes(), []byte("0.070 0.090 0.130 RG ")); total != Casillas+2 || negras != total {
			t.Errorf("%s: %d líneas negras de %d", color, negras, total)
		}
	}
}

// enPDF es un texto sin tildes tal como queda escrito en la página.
func enPDF(s string) []byte { return fmt.Appendf(nil, "%X", s) }

func TestCadaTablaLlevaSuNumero(t *testing.T) {
	var l lienzo
	tablas := [][]int{make([]int, Casillas), make([]int, Casillas)}
	dibujarTablas(&l, Diseno{}, Hoja{Numero: 12, Cartones: tablas}, negro, nil, 100, 700)
	for _, s := range []string{"Tabla 1", "Tabla 2", "00012-1", "00012-2"} {
		if bytes.Count(l.Bytes(), enPDF(s)) != 1 {
			t.Errorf("falta %q", s)
		}
	}
	// Una muestra no lleva número: no es una hoja que se pueda comprobar.
	var m lienzo
	dibujarTablas(&m, Diseno{}, Hoja{Cartones: tablas}, negro, nil, 100, 700)
	if !bytes.Contains(m.Bytes(), enPDF("Tabla 2")) || bytes.Contains(m.Bytes(), enPDF("00000-")) {
		t.Error("la muestra debe decir qué tabla es, sin número")
	}
}

func TestSinRotuloElNumeroVaUnaSolaVezArriba(t *testing.T) {
	var l lienzo
	d := Diseno{Color: "#1e3a5f", Encabezado: Encabezado{SinRotulo: true}}
	h := Hoja{Numero: 12, Codigo: "ABCD2345", Cartones: [][]int{make([]int, Casillas), make([]int, Casillas)}}
	if err := dibujar(&l, d, h, nil, negro, nil); err != nil {
		t.Fatal(err)
	}
	if n := bytes.Count(l.Bytes(), enPDF("Tabla ")); n != 1 {
		t.Errorf("«Tabla» sale %d veces", n)
	}
	if bytes.Count(l.Bytes(), enPDF("00012")) != 1 || bytes.Contains(l.Bytes(), enPDF("Hoja")) {
		t.Error("arriba debe decir «Tabla N.º 00012»")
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
