package testsupport_test

import (
	"database/sql"
	"fmt"
	"os"
	"strings"
	"testing"

	"bingo-web.local/api/internal/testsupport"
)

func TestBaseMigradaYUTC(t *testing.T) {
	db, dsn := testsupport.NuevaBDConDSN(t)
	var nombre, zona string
	if err := db.QueryRow("SELECT current_database()").Scan(&nombre); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(nombre, "prueba_") || !strings.Contains(dsn, nombre) {
		t.Fatalf("base o DSN inesperado: %s, %s", nombre, dsn)
	}
	var cantidad int
	err := db.QueryRow("SELECT count(*) FROM migraciones WHERE nombre = $1", "0001_base.sql").Scan(&cantidad)
	if err != nil || cantidad != 1 {
		t.Fatalf("migración base: %d, %v", cantidad, err)
	}
	if err := db.QueryRow("SHOW timezone").Scan(&zona); err != nil || zona != "UTC" {
		t.Fatalf("zona: %s, %v", zona, err)
	}
}

func TestBasesAisladas(t *testing.T) {
	primera := testsupport.NuevaBD(t)
	segunda := testsupport.NuevaBD(t)
	var a, b string
	if err := primera.QueryRow("SELECT current_database()").Scan(&a); err != nil {
		t.Fatal(err)
	}
	if err := segunda.QueryRow("SELECT current_database()").Scan(&b); err != nil {
		t.Fatal(err)
	}
	if a == b {
		t.Fatal("las bases son iguales")
	}
	if _, err := primera.Exec("CREATE TABLE aislamiento (id int)"); err != nil {
		t.Fatal(err)
	}
	var existe bool
	if err := segunda.QueryRow("SELECT to_regclass('aislamiento') IS NOT NULL").Scan(&existe); err != nil || existe {
		t.Fatalf("tabla visible en otra base: %v, %v", existe, err)
	}
}

func TestLimpieza(t *testing.T) {
	var nombre string
	if !t.Run("base", func(t *testing.T) {
		db := testsupport.NuevaBD(t)
		if err := db.QueryRow("SELECT current_database()").Scan(&nombre); err != nil {
			t.Fatal(err)
		}
	}) {
		t.Fatal("falló la subprueba")
	}
	admin, err := sql.Open("pgx", os.Getenv("TEST_DB_DSN"))
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	var existe bool
	if err := admin.QueryRow("SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)", nombre).
		Scan(&existe); err != nil || existe {
		t.Fatalf("base no eliminada: %v, %v", existe, err)
	}
}

func TestBasesEnParalelo(t *testing.T) {
	for i := 0; i < 10; i++ {
		t.Run(fmt.Sprintf("base_%d", i), func(t *testing.T) {
			t.Parallel()
			db := testsupport.NuevaBD(t)
			var cantidad int
			if err := db.QueryRow("SELECT count(*) FROM migraciones WHERE nombre = $1", "0001_base.sql").
				Scan(&cantidad); err != nil || cantidad != 1 {
				t.Fatalf("migración base: %d, %v", cantidad, err)
			}
		})
	}
}
