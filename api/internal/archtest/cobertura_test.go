package archtest

import (
	"io/fs"
	"path/filepath"
	"strings"
	"testing"
)

// paquetesDeProduccion devuelve los directorios de api/internal y api/cmd con código de
// producción que TestNoHayConsultasConSQLInterpolado analiza (los exentos no entran).
func paquetesDeProduccion(t *testing.T) map[string]int {
	t.Helper()
	paquetes := map[string]int{}
	for _, raiz := range []string{"../../internal", "../../cmd"} {
		err := filepath.WalkDir(raiz, func(ruta string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if d.IsDir() || !strings.HasSuffix(ruta, ".go") || strings.HasSuffix(ruta, "_test.go") {
				return nil
			}
			abs, _ := filepath.Abs(ruta)
			if Exento(abs) {
				return nil
			}
			paquetes[filepath.Base(filepath.Dir(abs))]++
			return nil
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	return paquetes
}

// Los paquetes compartidos que escriben SQL (transacciones, bloqueos, auditoría) y el
// del módulo de referencia deben estar DENTRO del análisis: si alguien los añadiera a la
// lista de exentos, el SQL armado con texto pasaría sin que nadie lo viera.
func TestElAnalisisIncluyeLosPaquetesCompartidos(t *testing.T) {
	paquetes := paquetesDeProduccion(t)
	for _, p := range []string{"dbx", "auditoria", "httpx", "authz", "auth", "app", "api"} {
		if paquetes[p] == 0 {
			t.Errorf("el paquete %q no se analiza (¿está exento o cambió de sitio?): %v", p, paquetes)
		}
	}
}

func TestSoloLaInfraestructuraDePruebasEstaExenta(t *testing.T) {
	for _, ruta := range []string{
		"/src/internal/dbx/unicidad.go", "/src/internal/auditoria/auditoria.go", "/src/internal/httpx/respuestas.go",
		"/src/internal/config/config.go", "/src/internal/authz/authz.go", "/src/cmd/api/main.go",
		"C:\\x\\api\\internal\\dbx\\tx.go", "C:\\x\\api\\internal\\auditoria\\historial.go",
	} {
		if Exento(ruta) {
			t.Errorf("%s no debe estar exento del análisis de SQL", ruta)
		}
	}
	for _, ruta := range []string{"/src/internal/testsupport/db.go", "/src/internal/migrate/migrate.go"} {
		if !Exento(ruta) {
			t.Errorf("%s debía seguir exento (SQL dinámico de infraestructura)", ruta)
		}
	}
}

// El SQL de los paquetes compartidos nuevos se arma con constantes: la regla los detecta
// si alguien lo rompiera (mismos patrones que usan dbx y auditoria).
func TestDetectaSQLInterpoladoEnElEstiloDeDbx(t *testing.T) {
	malos := map[string]string{
		"nombre del bloqueo concatenado": `func f(c Conn, n string) { c.QueryRowContext(ctx, "SELECT pg_advisory_xact_lock(hashtextextended('" + n + "', 0))") }`,
		"tipo de auditoría interpolado":  `func f(tx Tx, tipo string) { tx.ExecContext(ctx, fmt.Sprintf("INSERT INTO auditoria (objetivo_tipo) VALUES ('%s')", tipo)) }`,
		"tabla del historial variable":   `func f(q Q, tabla string) { q.QueryContext(ctx, "SELECT * FROM " + tabla) }`,
	}
	for nombre, fuente := range malos {
		if v := violaciones(t, fuente); len(v) == 0 {
			t.Errorf("%s: debía detectarse y no se detectó", nombre)
		}
	}
	buenos := map[string]string{
		"bloqueo parametrizado": "const sqlTomar = `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`\n" +
			`func f(c Conn) { c.QueryRowContext(ctx, sqlTomar, n) }`,
	}
	for nombre, fuente := range buenos {
		if v := violaciones(t, fuente); len(v) != 0 {
			t.Errorf("%s: no debía haber violaciones: %+v", nombre, v)
		}
	}
}
