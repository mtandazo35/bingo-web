package hojapdf

import (
	"bytes"
	"compress/zlib"
	"fmt"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"
)

// Imagen es un JPEG o un PNG con su sitio. Lugar: izquierda, centro, derecha, completo (todo el ancho) o tabla, encima de
// las letras BINGO de la tabla número Tabla (0 = de todas). Tamano: chico, normal o grande.
type Imagen struct {
	Datos  []byte
	Lugar  string
	Tabla  int
	Tamano string
}

// foto es una imagen lista para el PDF. alfa, si la hay, es su transparencia.
type foto struct {
	Imagen
	nombre string
	w, h   float64
	filtro string
	color  []byte
	alfa   []byte
	x, y   float64
	dw, dh float64
}

func comprimir(b []byte) ([]byte, error) {
	var r bytes.Buffer
	z := zlib.NewWriter(&r)
	_, _ = z.Write(b)
	err := z.Close()
	return r.Bytes(), err
}

func preparar(xs []Imagen) ([]*foto, error) {
	var r []*foto
	for i, x := range xs {
		f := &foto{Imagen: x, nombre: fmt.Sprintf("I%d", i)}
		if cfg, err := jpeg.DecodeConfig(bytes.NewReader(x.Datos)); err == nil {
			f.w, f.h, f.filtro, f.color = float64(cfg.Width), float64(cfg.Height), "/DCTDecode", x.Datos
			r = append(r, f)
			continue
		}
		origen, err := png.Decode(bytes.NewReader(x.Datos))
		if err != nil {
			return nil, fmt.Errorf("hojapdf: imagen %d: %w", i, err)
		}
		m := image.NewNRGBA(image.Rect(0, 0, origen.Bounds().Dx(), origen.Bounds().Dy()))
		draw.Draw(m, m.Bounds(), origen, origen.Bounds().Min, draw.Src)
		color, alfa := make([]byte, 0, len(m.Pix)/4*3), make([]byte, 0, len(m.Pix)/4)
		for p := 0; p < len(m.Pix); p += 4 {
			color, alfa = append(color, m.Pix[p:p+3]...), append(alfa, m.Pix[p+3])
		}
		f.w, f.h, f.filtro = float64(m.Rect.Dx()), float64(m.Rect.Dy()), "/FlateDecode"
		if f.color, err = comprimir(color); err != nil {
			return nil, err
		}
		if f.alfa, err = comprimir(alfa); err != nil {
			return nil, err
		}
		r = append(r, f)
	}
	return r, nil
}

func (l *lienzo) foto(f *foto, x, y, w, h float64) {
	fmt.Fprintf(l, "q %.2f 0 0 %.2f %.2f %.2f cm /%s Do Q\n", w, h, x, alto-y-h, f.nombre)
}

const huecoImagenes = 6.0

// fila es un grupo de imágenes una al lado de otra.
type fila struct {
	fotos []*foto
	w, h  float64
}

// enFila da a cada imagen su tamaño (alto según Tamano, ancho como mucho proporcion veces ese alto) y encoge el grupo si
// no cabe en tope.
func enFila(fotos []*foto, altos map[string]float64, proporcion, tope float64) fila {
	r := fila{fotos: fotos}
	for _, f := range fotos {
		a := altos[f.Tamano]
		k := min(a/f.h, a*proporcion/f.w)
		f.dw, f.dh = f.w*k, f.h*k
		r.w += f.dw
		r.h = max(r.h, f.dh)
	}
	if len(fotos) == 0 {
		return r
	}
	huecos := huecoImagenes * float64(len(fotos)-1)
	if r.w+huecos > tope {
		k := (tope - huecos) / r.w
		for _, f := range fotos {
			f.dw, f.dh = f.dw*k, f.dh*k
		}
		r.w, r.h = r.w*k, r.h*k
	}
	r.w += huecos
	return r
}

// pintar dibuja la fila desde x, con las imágenes centradas a lo alto en la altura dada.
func (r fila) pintar(l *lienzo, x, y, altura float64) {
	for _, f := range r.fotos {
		l.foto(f, x, y+(altura-f.dh)/2, f.dw, f.dh)
		x += f.dw + huecoImagenes
	}
}

func en(fotos []*foto, lugar string) []*foto {
	var r []*foto
	for _, f := range fotos {
		if f.Lugar == lugar {
			r = append(r, f)
		}
	}
	return r
}

func deTabla(fotos []*foto, tabla int) []*foto {
	var r []*foto
	for _, f := range en(fotos, "tabla") {
		if f.Tabla == 0 || f.Tabla == tabla {
			r = append(r, f)
		}
	}
	return r
}
