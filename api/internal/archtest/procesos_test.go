package archtest

import (
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// La aplicación web nunca ejecuta procesos: actualizar es cosa del servidor (docs/modulos/actualizacion.md §1).
func TestLaAPINoEjecutaProcesos(t *testing.T) {
	vistos := 0
	err := filepath.WalkDir(filepath.Join("..", ".."), func(ruta string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(ruta, ".go") || strings.HasSuffix(ruta, "_test.go") {
			return err
		}
		f, err := parser.ParseFile(token.NewFileSet(), ruta, nil, parser.ImportsOnly)
		if err != nil {
			return err
		}
		vistos++
		for _, imp := range f.Imports {
			nombre, _ := strconv.Unquote(imp.Path.Value)
			// main.go usa syscall solo para la señal de apagado.
			if nombre == "os/exec" || (nombre == "syscall" && filepath.Base(ruta) != "main.go") || strings.HasPrefix(nombre, "golang.org/x/sys") {
				t.Errorf("%s importa %s", ruta, nombre)
			}
		}
		return nil
	})
	if err != nil || vistos < 20 {
		t.Fatalf("archivos vistos: %d, error: %v", vistos, err)
	}
}
