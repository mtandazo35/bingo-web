package migrate_test

import (
	"context"
	"database/sql"
	"fmt"
	"reflect"
	"strings"
	"sync"
	"testing"
	"testing/fstest"

	"bingo-web.local/api/internal/migrate"
	"bingo-web.local/api/internal/testsupport"
)

func existeTabla(t *testing.T, db *sql.DB, nombre string) bool {
	t.Helper()
	var existe bool
	if err := db.QueryRow("SELECT to_regclass($1) IS NOT NULL", nombre).Scan(&existe); err != nil {
		t.Fatal(err)
	}
	return existe
}

func TestAplicacionYRepeticion(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	archivos := fstest.MapFS{
		"9001_a.sql": {Data: []byte("CREATE TABLE t_a (id int);")},
		"9002_b.sql": {Data: []byte("CREATE TABLE t_b (id int);")},
	}
	aplicadas, err := migrate.Up(ctx, db, archivos)
	if err != nil || !reflect.DeepEqual(aplicadas, []string{"9001_a.sql", "9002_b.sql"}) {
		t.Fatalf("aplicación: %v, %v", aplicadas, err)
	}
	if !existeTabla(t, db, "t_a") || !existeTabla(t, db, "t_b") {
		t.Fatal("faltan tablas migradas")
	}
	aplicadas, err = migrate.Up(ctx, db, archivos)
	if err != nil || aplicadas == nil || len(aplicadas) != 0 {
		t.Fatalf("repetición: %v, %v", aplicadas, err)
	}
	archivos["9001_a.sql"] = &fstest.MapFile{Data: []byte("SELECT 2;")}
	_, err = migrate.Up(ctx, db, archivos)
	if err == nil || !strings.Contains(err.Error(), "9001_a.sql") || !strings.Contains(err.Error(), "contenido cambió") {
		t.Fatalf("cambio no detectado: %v", err)
	}
}

func TestVariasSentenciasYRollback(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	archivos := fstest.MapFS{
		"9003_c.sql": {Data: []byte("CREATE TABLE t_c (id int); INSERT INTO t_c VALUES (7);")},
		"9005_d.sql": {Data: []byte("CREATE TABLE t_d (id int); SELECT * FROM no_existe;")},
		"9006_e.sql": {Data: []byte("CREATE TABLE t_e (id int);")},
	}
	aplicadas, err := migrate.Up(ctx, db, archivos)
	if err == nil || !strings.Contains(err.Error(), "9005_d.sql") ||
		!reflect.DeepEqual(aplicadas, []string{"9003_c.sql"}) {
		t.Fatalf("resultado inesperado: %v, %v", aplicadas, err)
	}
	var valor int
	if err := db.QueryRow("SELECT id FROM t_c").Scan(&valor); err != nil || valor != 7 {
		t.Fatalf("varias sentencias: %d, %v", valor, err)
	}
	if existeTabla(t, db, "t_d") || existeTabla(t, db, "t_e") {
		t.Fatal("se aplicó una migración fallida o posterior")
	}
	var cantidad int
	if err := db.QueryRow("SELECT count(*) FROM migraciones WHERE nombre IN ($1, $2)",
		"9005_d.sql", "9006_e.sql").Scan(&cantidad); err != nil || cantidad != 0 {
		t.Fatalf("migraciones anotadas: %d, %v", cantidad, err)
	}
}

func TestConcurrencia(t *testing.T) {
	db := testsupport.NuevaBD(t)
	archivos := fstest.MapFS{
		"9001_a.sql": {Data: []byte("CREATE TABLE t_a (id int);")},
		"9002_b.sql": {Data: []byte("CREATE TABLE t_b (id int);")},
		"9003_c.sql": {Data: []byte("CREATE TABLE t_c (id int);")},
	}
	type resultado struct {
		cantidad int
		err      error
	}
	resultados := make(chan resultado, 8)
	inicio := make(chan struct{})
	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			<-inicio
			aplicadas, err := migrate.Up(context.Background(), db, archivos)
			resultados <- resultado{len(aplicadas), err}
		}()
	}
	close(inicio)
	wg.Wait()
	close(resultados)
	total := 0
	for resultado := range resultados {
		if resultado.err != nil {
			t.Fatal(resultado.err)
		}
		total += resultado.cantidad
	}
	if total != 3 {
		t.Fatalf("total aplicado: %d", total)
	}
	for nombre := range archivos {
		var cantidad int
		if err := db.QueryRow("SELECT count(*) FROM migraciones WHERE nombre = $1", nombre).Scan(&cantidad); err != nil ||
			cantidad != 1 {
			t.Fatalf("filas de %s: %d, %v", nombre, cantidad, err)
		}
	}
}

func TestOrdenAlfabetico(t *testing.T) {
	db := testsupport.NuevaBD(t)
	archivos := fstest.MapFS{
		"9010_x.sql": {Data: []byte("SELECT 1;")},
		"9002_y.sql": {Data: []byte("SELECT 2;")},
	}
	aplicadas, err := migrate.Up(context.Background(), db, archivos)
	if err != nil || !reflect.DeepEqual(aplicadas, []string{"9002_y.sql", "9010_x.sql"}) {
		t.Fatal(fmt.Sprintf("orden: %v, %v", aplicadas, err))
	}
}
