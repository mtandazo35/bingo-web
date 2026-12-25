package actualizacion

import (
	"encoding/json"
	"errors"
	"io"
	"io/fs"
	"os"
	"path/filepath"
)

const (
	pedidoActualizar = "actualizar.json"
	pedidoComprobar  = "comprobar.json"
	// maxArchivo de sobra para el estado y las notas de una versión.
	maxArchivo = 64 << 10
)

// buzon es la carpeta que comparten la API y el actualizador: pedido/ la escribe la API y estado/, el servidor.
type buzon struct{ dir string }

// leerJSON devuelve false si el archivo no está o no se entiende.
func leerJSON(ruta string, destino any) bool {
	f, err := os.Open(ruta)
	if err != nil {
		return false
	}
	defer f.Close()
	contenido, err := io.ReadAll(io.LimitReader(f, maxArchivo))
	return err == nil && json.Unmarshal(contenido, destino) == nil
}

func (b buzon) disponible() *Disponible {
	var d Disponible
	if b.dir == "" || !leerJSON(filepath.Join(b.dir, "estado", "disponible.json"), &d) {
		return nil
	}
	return &d
}

func (b buzon) estado() *estado {
	var e estado
	if b.dir == "" || !leerJSON(filepath.Join(b.dir, "estado", "estado.json"), &e) || e.Codigo == "" {
		return nil
	}
	return &e
}

// dejar escribe el pedido de una vez: el actualizador nunca lo ve a medias.
func (b buzon) dejar(nombre string, pedido any) error {
	if b.dir == "" {
		return ErrSinActualizador
	}
	contenido, err := json.Marshal(pedido)
	if err != nil {
		return err
	}
	f, err := os.CreateTemp(filepath.Join(b.dir, "pedido"), ".nuevo-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	_, err = f.Write(contenido)
	if err = errors.Join(err, f.Close()); err != nil {
		return err
	}
	return os.Rename(f.Name(), filepath.Join(b.dir, "pedido", nombre))
}

// retirar quita un pedido que nadie recogió; false si ya no estaba.
func (b buzon) retirar(nombre string) (bool, error) {
	err := os.Remove(filepath.Join(b.dir, "pedido", nombre))
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	return err == nil, err
}
