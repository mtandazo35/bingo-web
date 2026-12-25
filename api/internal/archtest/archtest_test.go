package archtest

import (
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

const cabecera = "package x\n"

func violaciones(t *testing.T, cuerpo string) []Violacion {
	t.Helper()
	v, err := ComprobarFuentes(map[string]string{"x.go": cabecera + cuerpo})
	if err != nil {
		t.Fatalf("el fuente de prueba no compila: %v", err)
	}
	return v
}

func TestPermiteSQLParametrizado(t *testing.T) {
	buenos := map[string]string{
		"literal":             `func f(db DB) { db.Query("SELECT id FROM usuarios WHERE correo = $1", c) }`,
		"literal con ctx":     `func f(db DB) { db.QueryRowContext(ctx, "SELECT 1 WHERE id = $1", id) }`,
		"literal largo":       "func f(db DB) { db.ExecContext(ctx, `UPDATE usuarios\n SET nombre = $1\n WHERE id = $2`, n, id) }",
		"constante":           `const q = "SELECT 1"` + "\n" + `func f(db DB) { db.Query(q) }`,
		"constante en bloque": "const (\n a = \"SELECT 1\"\n b = \"SELECT 2\"\n)\nfunc f(db DB) { db.Query(b) }",
		"suma de constantes":  `const sel = "SELECT id "` + "\n" + `func f(db DB) { db.Query(sel + "FROM usuarios WHERE id = $1", id) }`,
		"suma de literales":   `func f(db DB) { db.Query("SELECT id " + "FROM usuarios") }`,
		"paréntesis":          `func f(db DB) { db.Query(("SELECT 1")) }`,
		"Query sin argumentos (p. ej. url.Query())": `func f(r R) { _ = r.URL.Query() }`,
		"Sprintf que no es SQL":                     `func f() { _ = fmt.Sprintf("usuario %d", 1) }`,
	}
	for nombre, fuente := range buenos {
		if v := violaciones(t, fuente); len(v) != 0 {
			t.Errorf("%s: no debía haber violaciones, hay %+v", nombre, v)
		}
	}
}

// Lo importante: la regla DETECTA el SQL armado a mano. Sin estos casos, un
// archtest roto que no detectara nada pasaría siempre en verde.
func TestDetectaSQLInterpolado(t *testing.T) {
	malos := map[string]string{
		"Sprintf en el argumento":              `func f(db DB) { db.Query(fmt.Sprintf("SELECT * FROM usuarios WHERE correo = '%s'", c)) }`,
		"concatenación con variable":           `func f(db DB) { db.Query("SELECT * FROM usuarios WHERE correo = '" + correo + "'") }`,
		"variable no constante":                `func f(db DB) { q := "SELECT 1"; db.Query(q) }`,
		"parámetro de función":                 `func f(db DB, q string) { db.Exec(q) }`,
		"llamada a función":                    `func f(db DB) { db.QueryRow(construir()) }`,
		"con contexto":                         `func f(db DB) { db.ExecContext(ctx, "DELETE FROM x WHERE id = " + id) }`,
		"Prepare":                              `func f(db DB) { db.Prepare("SELECT " + col + " FROM t") }`,
		"Sprintf aparte (variable intermedia)": `func f() { q := fmt.Sprintf("DELETE FROM usuarios WHERE id = %d", 1); _ = q }`,
		"Sprintf con INSERT":                   `func f() { _ = fmt.Sprintf("insert into t values (%s)", v) }`,
	}
	for nombre, fuente := range malos {
		if v := violaciones(t, fuente); len(v) == 0 {
			t.Errorf("%s: debía detectarse y no se detectó", nombre)
		}
	}
}

func TestViolacionIndicaArchivoYLinea(t *testing.T) {
	v, err := ComprobarFuentes(map[string]string{
		"a.go": "package x\n\nfunc f(db DB) {\n\tdb.Query(\"SELECT \" + x)\n}\n",
	})
	if err != nil || len(v) != 1 || v[0].Archivo != "a.go" || v[0].Linea != 4 {
		t.Fatalf("ubicación incorrecta: %+v (err=%v)", v, err)
	}
}

func TestConstanteDeOtroArchivoDelMismoPaquete(t *testing.T) {
	v, err := ComprobarFuentes(map[string]string{
		"consultas.go": "package x\nconst sqlUsuario = \"SELECT 1\"\n",
		"uso.go":       "package x\nfunc f(db DB) { db.Query(sqlUsuario) }\n",
	})
	if err != nil || len(v) != 0 {
		t.Errorf("una constante declarada en otro archivo debía aceptarse: %+v (err=%v)", v, err)
	}
}

func TestExento(t *testing.T) {
	for ruta, esperado := range map[string]bool{
		"../testsupport/db.go":                false, // ruta relativa sin la parte /internal/
		"/src/internal/testsupport/db.go":     true,
		"/src/internal/migrate/migrate.go":    true,
		"C:\\x\\api\\internal\\migrate\\m.go": true,
		"/src/internal/usuarios/store.go":     false,
		"/src/internal/auth/service.go":       false,
	} {
		if Exento(ruta) != esperado {
			t.Errorf("Exento(%q) = %v, esperado %v", ruta, !esperado, esperado)
		}
	}
}

// LA PRUEBA REAL: ningún archivo de producción de la API arma SQL con texto.
func TestNoHayConsultasConSQLInterpolado(t *testing.T) {
	fuentes := map[string]string{}
	for _, raiz := range []string{"../../internal", "../../cmd"} {
		err := filepath.WalkDir(raiz, func(ruta string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() || !strings.HasSuffix(ruta, ".go") || strings.HasSuffix(ruta, "_test.go") {
				return nil
			}
			rutaAbs, _ := filepath.Abs(ruta)
			if Exento(rutaAbs) {
				return nil
			}
			b, err := os.ReadFile(ruta)
			if err != nil {
				return err
			}
			fuentes[filepath.ToSlash(rutaAbs)] = string(b)
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	if len(fuentes) < 5 {
		t.Fatalf("solo se analizaron %d archivos: la ruta de búsqueda está mal", len(fuentes))
	}
	v, err := ComprobarFuentes(fuentes)
	if err != nil {
		t.Fatal(err)
	}
	for _, x := range v {
		t.Errorf("%s:%d  %s", x.Archivo, x.Linea, x.Motivo)
	}
	t.Logf("%d archivos de producción analizados", len(fuentes))
}
