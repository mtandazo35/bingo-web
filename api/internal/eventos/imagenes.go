package eventos

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"image"
	"image/draw"
	"image/jpeg"
	"image/png"
	"slices"
)

const (
	maxImagenes = 10
	// maxLadoImagen acota la memoria que ocupa decodificar una imagen enviada.
	maxLadoImagen = 2000
	// MaxCuerpoEvento es el tamaño máximo al guardar un evento con sus imágenes nuevas (nginx.conf pone el mismo).
	MaxCuerpoEvento = 12 << 20
)

var (
	lugares = []string{"izquierda", "centro", "derecha", "completo", lugarTabla}
	tamanos = []string{"chico", "normal", "grande"}
)

const lugarTabla = "tabla"

// Imagen es una imagen guardada y su sitio en la hoja. Tabla solo cuenta con lugar "tabla": 0 = en todas.
type Imagen struct {
	ID     int64  `json:"id"`
	Lugar  string `json:"lugar"`
	Tabla  int    `json:"tabla"`
	Tamano string `json:"tamano"`
}

// EntradaImagen es una imagen al guardar: una que ya estaba (ID) o una nueva (Imagen, en base64).
type EntradaImagen struct {
	ID     int64  `json:"id,omitempty"`
	Imagen string `json:"imagen,omitempty"`
	Lugar  string `json:"lugar"`
	Tabla  int    `json:"tabla"`
	Tamano string `json:"tamano"`
	tipo   string
	datos  []byte
}

// validarImagenes comprueba y vuelve a codificar las nuevas: nunca se guardan los bytes que llegaron.
func (e *Entrada) validarImagenes() string {
	if len(e.Imagenes) > maxImagenes {
		return "Máximo 10 imágenes."
	}
	for i := range e.Imagenes {
		x := &e.Imagenes[i]
		if x.Lugar != lugarTabla {
			x.Tabla = 0
		}
		if !slices.Contains(lugares, x.Lugar) || !slices.Contains(tamanos, x.Tamano) || x.Tabla < 0 || x.Tabla > e.TablasPorHoja ||
			(x.ID > 0) == (x.Imagen != "") {
			return "El lugar o el tamaño de una imagen no es válido."
		}
		if x.ID > 0 {
			continue
		}
		b, err := base64.StdEncoding.DecodeString(x.Imagen)
		if err == nil {
			x.datos, x.tipo, err = normalizarImagen(b)
		}
		if err != nil {
			return "Cada imagen debe ser PNG o JPG de hasta 2000 x 2000."
		}
	}
	return ""
}

// normalizarImagen devuelve un JPEG o, si tiene transparencia, un PNG.
func normalizarImagen(datos []byte) ([]byte, string, error) {
	cfg, _, err := image.DecodeConfig(bytes.NewReader(datos))
	if err != nil {
		return nil, "", err
	}
	if cfg.Width < 1 || cfg.Height < 1 || cfg.Width > maxLadoImagen || cfg.Height > maxLadoImagen {
		return nil, "", errors.New("tamaño de imagen fuera de rango")
	}
	origen, _, err := image.Decode(bytes.NewReader(datos))
	if err != nil {
		return nil, "", err
	}
	var b bytes.Buffer
	if o, ok := origen.(interface{ Opaque() bool }); ok && o.Opaque() {
		lienzo := image.NewRGBA(image.Rect(0, 0, cfg.Width, cfg.Height))
		draw.Draw(lienzo, lienzo.Bounds(), origen, origen.Bounds().Min, draw.Src)
		err = jpeg.Encode(&b, lienzo, &jpeg.Options{Quality: 90})
		return b.Bytes(), "image/jpeg", err
	}
	lienzo := image.NewNRGBA(image.Rect(0, 0, cfg.Width, cfg.Height))
	draw.Draw(lienzo, lienzo.Bounds(), origen, origen.Bounds().Min, draw.Src)
	err = png.Encode(&b, lienzo)
	return b.Bytes(), "image/png", err
}

func entradasDe(xs []Imagen) []EntradaImagen {
	r := make([]EntradaImagen, len(xs))
	for i, x := range xs {
		r[i] = EntradaImagen{ID: x.ID, Lugar: x.Lugar, Tabla: x.Tabla, Tamano: x.Tamano}
	}
	return r
}

// guardarImagenes deja en el evento exactamente las pedidas, en ese orden, y las devuelve con su id y sin sus datos.
func guardarImagenes(ctx context.Context, tx *sql.Tx, id int64, actuales []Imagen, pedidas []EntradaImagen) ([]EntradaImagen, error) {
	final := make([]EntradaImagen, len(pedidas))
	conservar := []int64{}
	for i, x := range pedidas {
		final[i] = EntradaImagen{ID: x.ID, Lugar: x.Lugar, Tabla: x.Tabla, Tamano: x.Tamano}
		if x.ID == 0 {
			continue
		}
		if slices.Contains(conservar, x.ID) || !slices.ContainsFunc(actuales, func(a Imagen) bool { return a.ID == x.ID }) {
			return nil, &ErrValidacion{Campos: map[string]string{"imagenes": "Una de las imágenes ya no existe. Vuelve a abrir el bingo."}}
		}
		conservar = append(conservar, x.ID)
	}
	if slices.Equal(jsonDe(final), jsonDe(entradasDe(actuales))) {
		return final, nil
	}
	if _, err := tx.ExecContext(ctx, sqlQuitarImagenes, id, conservar); err != nil {
		return nil, err
	}
	for i, x := range pedidas {
		var err error
		if x.ID > 0 {
			_, err = tx.ExecContext(ctx, sqlMoverImagen, x.ID, i, x.Lugar, x.Tabla, x.Tamano)
		} else {
			err = tx.QueryRowContext(ctx, sqlInsertarImagen, id, i, x.Lugar, x.Tabla, x.Tamano, x.tipo, x.datos).Scan(&final[i].ID)
		}
		if err != nil {
			return nil, err
		}
	}
	return final, nil
}

func jsonDe(v any) []byte {
	b, _ := json.Marshal(v)
	return b
}

// Archivo es el contenido de una imagen con su sitio en la hoja.
type Archivo struct {
	Imagen
	Tipo  string
	Datos []byte
}

// Archivos devuelve las imágenes del evento, en orden; con imagen > 0, solo esa.
func (s *Service) Archivos(ctx context.Context, id, imagen int64) ([]Archivo, error) {
	filas, err := s.db.QueryContext(ctx, sqlLeerImagenes, id, imagen)
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var r []Archivo
	for filas.Next() {
		var a Archivo
		if err := filas.Scan(&a.ID, &a.Lugar, &a.Tabla, &a.Tamano, &a.Tipo, &a.Datos); err != nil {
			return nil, err
		}
		r = append(r, a)
	}
	return r, filas.Err()
}
