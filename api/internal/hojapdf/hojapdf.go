// Package hojapdf dibuja las hojas de cartones en un PDF A4 vertical, sin dependencias externas: textos con las
// fuentes estándar Helvetica (no se incrustan), cajas de color e imágenes JPEG o PNG.
package hojapdf

import (
	"bytes"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"

	"bingo-web.local/api/internal/qr"
	"golang.org/x/text/encoding/charmap"
)

const (
	ancho  = 595.28
	alto   = 841.89
	margen = 28.0
)

// Diseno son los textos y colores comunes a todas las hojas.
type Diseno struct {
	Titulo, Subtitulo, Organizador, Lugar, Fecha, Hora, Valor, Nota, Centro, Color string
	Premios                                                                        []string
	Encabezado                                                                     Encabezado
	Imagenes                                                                       []Imagen
}

// Hoja son los cartones de una página. Numero 0 es una muestra.
type Hoja struct {
	Numero   int
	Codigo   string
	Cartones [][]int
	// QR es el texto del código de arriba a la derecha; vacío, no se dibuja.
	QR string
}

// fuente: F1 normal, F2 negrita.
type fuente int

const (
	normal  fuente = 1
	negrita fuente = 2
)

// Anchos de Helvetica y Helvetica-Bold para los caracteres 32 a 126 (milésimas del tamaño).
var anchos = map[fuente][95]int{
	normal: {278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556,
		556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556,
		833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500,
		556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
		334, 260, 334, 584},
	negrita: {278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556,
		556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611,
		833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556,
		611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
		389, 280, 389, 584},
}

// sinTilde lleva una letra acentuada a su base, que mide lo mismo.
var sinTilde = strings.NewReplacer("á", "a", "é", "e", "í", "i", "ó", "o", "ú", "u", "ü", "u", "ñ", "n", "Á", "A", "É", "E",
	"Í", "I", "Ó", "O", "Ú", "U", "Ü", "U", "Ñ", "N", "¿", "?", "¡", "!", "º", "*", "ª", "*", "°", "*")

func medir(f fuente, tam float64, s string) float64 {
	total := 0
	for _, r := range sinTilde.Replace(s) {
		if r >= 32 && r <= 126 {
			total += anchos[f][r-32]
		} else {
			total += 600
		}
	}
	return float64(total) * tam / 1000
}

// ajustar reduce el tamaño hasta que el texto quepa (con un mínimo) y, si aun así no cabe, lo corta con «...».
func ajustar(f fuente, tam, minimo, max float64, s string) (string, float64) {
	if w := medir(f, tam, s); w > max {
		tam = tam * max / w
	}
	if tam >= minimo {
		return s, tam
	}
	r := []rune(s)
	for len(r) > 0 && medir(f, minimo, string(r)+"...") > max {
		r = r[:len(r)-1]
	}
	return strings.TrimSpace(string(r)) + "...", minimo
}

type rgb struct{ r, g, b float64 }

var (
	negro  = rgb{0.07, 0.09, 0.13}
	gris   = rgb{0.36, 0.40, 0.46}
	blanco = rgb{1, 1, 1}
)

func leerColor(s string) (rgb, error) {
	n, err := strconv.ParseUint(strings.TrimPrefix(s, "#"), 16, 32)
	if err != nil || len(s) != 7 {
		return rgb{}, fmt.Errorf("hojapdf: color inválido %q", s)
	}
	return rgb{float64(n>>16) / 255, float64(n>>8&255) / 255, float64(n&255) / 255}, nil
}

func (c rgb) clara() rgb {
	const k = 0.88
	return rgb{c.r + (1-c.r)*k, c.g + (1-c.g)*k, c.b + (1-c.b)*k}
}

// contraste elige texto blanco u oscuro según la luminosidad del fondo.
func (c rgb) contraste() rgb {
	if 0.299*c.r+0.587*c.g+0.114*c.b > 0.62 {
		return negro
	}
	return blanco
}

// sobreBlanco es el color para escribir en el papel: uno claro no se leería y pasa a negro.
func (c rgb) sobreBlanco() rgb {
	if c.contraste() == negro {
		return negro
	}
	return c
}

// lienzo escribe una página. Las coordenadas van desde arriba a la izquierda.
type lienzo struct{ bytes.Buffer }

func (l *lienzo) caja(x, y, w, h float64, c rgb) {
	fmt.Fprintf(l, "%.3f %.3f %.3f rg %.2f %.2f %.2f %.2f re f\n", c.r, c.g, c.b, x, alto-y-h, w, h)
}

func (l *lienzo) borde(x, y, w, h, grosor float64, c rgb) {
	fmt.Fprintf(l, "%.3f %.3f %.3f RG %.2f w %.2f %.2f %.2f %.2f re S\n", c.r, c.g, c.b, grosor, x, alto-y-h, w, h)
}

// texto escribe s con la línea base en y. alinear: 0 izquierda, 0.5 centro, 1 derecha de x.
func (l *lienzo) texto(f fuente, tam, x, y, alinear float64, c rgb, s string) {
	if s == "" {
		return
	}
	x -= medir(f, tam, s) * alinear
	var b []byte
	for _, r := range s {
		if v, ok := charmap.Windows1252.EncodeRune(r); ok {
			b = append(b, v)
		} else {
			b = append(b, '?')
		}
	}
	fmt.Fprintf(l, "BT /F%d %.2f Tf %.3f %.3f %.3f rg %.2f %.2f Td <%X> Tj ET\n", f, tam, c.r, c.g, c.b, x, alto-y, b)
}

// codigoQR pinta los módulos negros en un solo trazo, por tramos: así no quedan rayas blancas entre ellos.
func (l *lienzo) codigoQR(x, y, lado float64, m [][]bool) {
	paso := lado / float64(len(m))
	l.WriteString("0 g\n")
	for f, fila := range m {
		for c := 0; c < len(fila); c++ {
			desde := c
			for c < len(fila) && fila[c] {
				c++
			}
			if c > desde {
				fmt.Fprintf(l, "%.3f %.3f %.3f %.3f re\n", x+paso*float64(desde), alto-y-paso*float64(f+1), paso*float64(c-desde), paso)
			}
		}
	}
	l.WriteString("f\n")
}

// linea escribe un texto ajustado al ancho máximo.
func (l *lienzo) linea(f fuente, tam, x, y, alinear, max float64, c rgb, s string) {
	s, tam = ajustar(f, tam, 6, max, s)
	l.texto(f, tam, x, y, alinear, c, s)
}

var (
	diasSemana = [...]string{"domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"}
	meses      = [...]string{"enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
		"octubre", "noviembre", "diciembre"}
)

// fechaLarga: «sábado, 2 de enero de 2027».
func fechaLarga(iso string) string {
	f, err := time.Parse(time.DateOnly, iso)
	if err != nil {
		return ""
	}
	return fmt.Sprintf("%s, %d de %s de %d", diasSemana[f.Weekday()], f.Day(), meses[f.Month()-1], f.Year())
}

// ladoQR es el tamaño impreso del código: 62 puntos, unos 22 mm.
const ladoQR = 62.0

// dibujar pinta una hoja: cabecera, tablas y pie. Las tablas ocupan todo lo que dejan libre los textos.
func dibujar(l *lienzo, d Diseno, h Hoja, codigo [][]bool, principal rgb, fotos []*foto) error {
	util := ancho - 2*margen
	centro := ancho / 2
	y, err := dibujarCabecera(l, d, codigo, principal, fotos)
	if err != nil {
		return err
	}

	// Franja con el número de hoja y el valor.
	l.caja(margen, y, util, 22, principal)
	sobre := principal.contraste()
	que := "Hoja"
	if d.Encabezado.SinRotulo {
		que = "Tabla"
	}
	numero := fmt.Sprintf("%s N.º %05d", que, h.Numero)
	if h.Numero == 0 {
		numero = "MUESTRA - SIN VALOR"
	}
	l.texto(negrita, 13, margen+8, y+15.5, 0, sobre, numero)
	if h.Numero != 0 {
		l.texto(normal, 9, centro, y+14.5, 0.5, sobre, "Código "+h.Codigo)
	}
	if d.Valor != "" {
		l.linea(negrita, 13, ancho-margen-8, y+15.5, 1, 180, sobre, "Valor: "+d.Valor)
	}
	y += 22 + 10

	// Pie, medido de abajo arriba.
	var datos []string
	if f := fechaLarga(d.Fecha); f != "" {
		if d.Hora != "" {
			f += " - " + d.Hora
		}
		datos = append(datos, "Fecha: "+f)
	} else if d.Hora != "" {
		datos = append(datos, "Hora: "+d.Hora)
	}
	if d.Lugar != "" {
		datos = append(datos, "Lugar: "+d.Lugar)
	}
	if d.Nota != "" {
		datos = append(datos, "Nota: "+d.Nota)
	}
	filasPremios := (len(d.Premios) + 1) / 2
	altoPie := float64(len(datos)) * 14
	if filasPremios > 0 {
		altoPie += 24 + float64(filasPremios)*14
	}
	fondo := alto - margen - altoPie
	if altoPie > 0 {
		fondo -= 10
	}

	dibujarTablas(l, d, h, principal, fotos, y, fondo)

	y = alto - margen - altoPie
	if filasPremios > 0 {
		l.caja(margen, y, util, 18, principal.clara())
		l.texto(negrita, 11, centro, y+13, 0.5, negro, "PREMIOS")
		y += 18
		for i, p := range d.Premios {
			x := margen + 4
			if i >= filasPremios {
				x = centro + 6
			}
			l.linea(normal, 10.5, x, y+13+float64(i%filasPremios)*14, 0, util/2-10, negro, strconv.Itoa(i+1)+". "+p)
		}
		y += float64(filasPremios)*14 + 6
	}
	for _, t := range datos {
		l.linea(negrita, 10.5, margen+4, y+11, 0, util-8, negro, t)
		y += 14
	}
	return nil
}

func dibujarTablas(l *lienzo, d Diseno, h Hoja, principal rgb, fotos []*foto, arriba, abajo float64) {
	n := len(h.Cartones)
	if n == 0 {
		return
	}
	columnas := 2
	if n == 1 {
		columnas = 1
	}
	filas := (n + columnas - 1) / columnas
	const separacion = 10.0
	rotulo := 13.0
	if d.Encabezado.SinRotulo {
		rotulo = 0
	}
	anchoTabla := min((ancho-2*margen-separacion*float64(columnas-1))/float64(columnas), 420)
	// Todas miden lo mismo aunque solo algunas lleven imagen encima: la franja más alta decide la proporción.
	franja := 0.0
	for i := range h.Cartones {
		franja = max(franja, franjaDe(deTabla(fotos, i+1)))
	}
	altoTabla := min((abajo-arriba-separacion*float64(filas-1))/float64(filas)-rotulo, anchoTabla*(6+franja)/5)
	// Centradas en el hueco disponible.
	x0 := (ancho - anchoTabla*float64(columnas) - separacion*float64(columnas-1)) / 2
	y0 := arriba + (abajo-arriba-(altoTabla+rotulo)*float64(filas)-separacion*float64(filas-1))/2
	for i, c := range h.Cartones {
		x, y := x0+float64(i%columnas)*(anchoTabla+separacion), y0+float64(i/columnas)*(altoTabla+rotulo+separacion)
		if rotulo > 0 {
			l.texto(negrita, 10, x+1, y+9, 0, negro, "Tabla "+strconv.Itoa(i+1))
			if h.Numero != 0 {
				l.texto(negrita, 10, x+anchoTabla-1, y+9, 1, negro, numeroDeTabla(h.Numero, i+1))
			}
		}
		dibujarTabla(l, d.Centro, c, principal, deTabla(fotos, i+1), x, y+rotulo, anchoTabla, altoTabla)
	}
}

// numeroDeTabla identifica una tabla en todo el bingo: el número de su hoja y su lugar en ella.
func numeroDeTabla(hoja, tabla int) string { return fmt.Sprintf("N.º %05d-%d", hoja, tabla) }

// franjaDe es el alto de las imágenes de una tabla, medido en casillas.
func franjaDe(fotos []*foto) float64 {
	r := 0.0
	for _, f := range fotos {
		r = max(r, altosTabla[f.Tamano])
	}
	return r
}

// dibujarTabla pinta una tabla. Sus líneas son siempre negras: con el color del bingo, uno claro no se vería.
func dibujarTabla(l *lienzo, centro string, c []int, principal rgb, fotos []*foto, x, y, w, h float64) {
	franja := franjaDe(fotos)
	cw, ch := w/5, h/(6+franja)
	l.borde(x, y, w, h, 1.6, negro)
	if franja > 0 {
		altos := map[string]float64{}
		for t, k := range altosTabla {
			altos[t] = k*ch - 4
		}
		f := enFila(fotos, altos, 100, w-8)
		f.pintar(l, x+(w-f.w)/2, y+2, franja*ch-4)
		y, h = y+franja*ch, h-franja*ch
	}
	letra := min(ch*0.72, cw*0.6)
	l.caja(x, y, w, ch, principal)
	for i, s := range []string{"B", "I", "N", "G", "O"} {
		l.texto(negrita, letra, x+cw*(float64(i)+0.5), y+ch/2+letra*0.36, 0.5, principal.contraste(), s)
	}
	for i, n := range c {
		cx, cy := x+cw*float64(i%5), y+ch*float64(i/5+1)
		switch {
		case i == 12 && n == 0:
			l.caja(cx, cy, cw, ch, principal.clara())
			texto := centro
			if texto == "" {
				texto = "LIBRE"
			}
			lineas, tam := encajarCentro(texto, cw-6, ch-4)
			for j, s := range lineas {
				l.texto(negrita, tam, cx+cw/2, cy+ch/2+tam*0.36+(float64(j)-float64(len(lineas)-1)/2)*tam*1.15, 0.5, negro, s)
			}
		case n > 0:
			l.texto(negrita, letra, cx+cw/2, cy+ch/2+letra*0.36, 0.5, negro, strconv.Itoa(n))
		default:
			l.caja(cx, cy, cw, ch, rgb{0.93, 0.94, 0.95})
		}
	}
	for i := range Casillas {
		l.borde(x+cw*float64(i%5), y+ch*float64(i/5+1), cw, ch, 0.8, negro)
	}
	l.borde(x, y, w, h, 1.6, negro)
}

// Casillas por tabla.
const Casillas = 25

// encajarCentro busca el tamaño más grande con el que el texto, partido por palabras, cabe en la casilla central.
func encajarCentro(s string, max, altoMax float64) ([]string, float64) {
	const minimo = 4.0
	for tam := min(altoMax*0.5, 26); tam > minimo; tam -= 0.25 {
		lineas := partir(s, max, tam)
		cabe := float64(len(lineas))*tam*1.15 <= altoMax
		for _, x := range lineas {
			cabe = cabe && medir(negrita, tam, x) <= max
		}
		if cabe {
			return lineas, tam
		}
	}
	corto, tam := ajustar(negrita, minimo, minimo, max, s)
	return []string{corto}, tam
}

// partir reparte las palabras en líneas que quepan a ese tamaño (una palabra más ancha queda sola en su línea).
func partir(s string, max, tam float64) []string {
	var lineas []string
	for _, p := range strings.Fields(s) {
		if n := len(lineas); n > 0 && medir(negrita, tam, lineas[n-1]+" "+p) <= max {
			lineas[n-1] += " " + p
		} else {
			lineas = append(lineas, p)
		}
	}
	return lineas
}

// Generar devuelve el PDF con una página por hoja.
func Generar(d Diseno, hojas []Hoja) ([]byte, error) {
	if len(hojas) == 0 {
		return nil, errors.New("hojapdf: no hay hojas")
	}
	principal, err := leerColor(d.Color)
	if err != nil {
		return nil, err
	}
	fotos, err := preparar(d.Imagenes)
	if err != nil {
		return nil, err
	}
	objetos := 0
	for _, f := range fotos {
		objetos++
		if f.alfa != nil {
			objetos++
		}
	}

	var pdf bytes.Buffer
	var posiciones []int
	abrir := func() int {
		posiciones = append(posiciones, pdf.Len())
		fmt.Fprintf(&pdf, "%d 0 obj\n", len(posiciones))
		return len(posiciones)
	}
	flujo := func(dic string, datos []byte) {
		fmt.Fprintf(&pdf, "<<%s /Length %d>>\nstream\n", dic, len(datos))
		pdf.Write(datos)
		pdf.WriteString("\nendstream\nendobj\n")
	}
	pdf.WriteString("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
	// Objetos fijos: 1 catálogo, 2 páginas, 3 y 4 fuentes; después las imágenes (con transparencia ocupan
	// dos) y, por cada hoja, contenido y página.
	abrir()
	pdf.WriteString("<</Type /Catalog /Pages 2 0 R>>\nendobj\n")
	abrir()
	pdf.WriteString("<</Type /Pages /Kids [")
	for i := range hojas {
		fmt.Fprintf(&pdf, "%d 0 R ", 6+objetos+2*i)
	}
	fmt.Fprintf(&pdf, "] /Count %d>>\nendobj\n", len(hojas))
	for _, nombre := range []string{"Helvetica", "Helvetica-Bold"} {
		abrir()
		fmt.Fprintf(&pdf, "<</Type /Font /Subtype /Type1 /BaseFont /%s /Encoding /WinAnsiEncoding>>\nendobj\n", nombre)
	}
	recursos := ""
	for _, f := range fotos {
		const forma = "/Type /XObject /Subtype /Image /Width %.0f /Height %.0f /BitsPerComponent 8 /ColorSpace %s /Filter %s%s"
		mascara := ""
		if f.alfa != nil {
			mascara = fmt.Sprintf(" /SMask %d 0 R", abrir())
			flujo(fmt.Sprintf(forma, f.w, f.h, "/DeviceGray", "/FlateDecode", ""), f.alfa)
		}
		recursos += fmt.Sprintf("/%s %d 0 R ", f.nombre, abrir())
		flujo(fmt.Sprintf(forma, f.w, f.h, "/DeviceRGB", f.filtro, mascara), f.color)
	}
	if recursos != "" {
		recursos = " /XObject <<" + recursos + ">>"
	}
	for _, h := range hojas {
		var l lienzo
		var codigo [][]bool
		if h.QR != "" && !d.Encabezado.SinQR {
			if codigo, err = qr.Codificar(h.QR); err != nil {
				return nil, err
			}
		}
		if err := dibujar(&l, d, h, codigo, principal, fotos); err != nil {
			return nil, err
		}
		comprimido, err := comprimir(l.Bytes())
		if err != nil {
			return nil, err
		}
		contenido := abrir()
		flujo("/Filter /FlateDecode", comprimido)
		abrir()
		fmt.Fprintf(&pdf, "<</Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Contents %d 0 R /Resources <</Font <</F1 3 0 R /F2 4 0 R>>%s>>>>\nendobj\n",
			ancho, alto, contenido, recursos)
	}
	inicio := pdf.Len()
	fmt.Fprintf(&pdf, "xref\n0 %d\n0000000000 65535 f \n", len(posiciones)+1)
	for _, p := range posiciones {
		fmt.Fprintf(&pdf, "%010d 00000 n \n", p)
	}
	fmt.Fprintf(&pdf, "trailer\n<</Size %d /Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n", len(posiciones)+1, inicio)
	return pdf.Bytes(), nil
}
