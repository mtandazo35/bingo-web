// Package testsupport reúne ayudantes de integración con una base PostgreSQL desechable por prueba, ya migrada.
// Las pruebas se ejecutan con bash scripts/test-api.sh, que define TEST_DB_DSN.
// Congelado: solo lo cambia el orquestador.
package testsupport

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"sort"
	"sync"
	"testing"
	"time"

	"bingo-web.local/api/internal/migrate"
	"bingo-web.local/api/migrations"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	_ "github.com/jackc/pgx/v5/stdlib"
)

// clavePlantilla serializa la creación de la plantilla entre procesos.
const clavePlantilla int64 = 0x706c616e74696c6d

var prepararUnaVez sync.Once
var nombrePlantilla string
var errorPlantilla error

// NuevaBD crea una base nueva para la prueba y la borra al terminar.
func NuevaBD(t testing.TB) *sql.DB {
	t.Helper()
	db, _ := NuevaBDConDSN(t)
	return db
}

// NuevaBDConDSN crea una base nueva y devuelve también su cadena de conexión.
func NuevaBDConDSN(t testing.TB) (*sql.DB, string) {
	t.Helper()
	base := os.Getenv("TEST_DB_DSN")
	if base == "" {
		t.Fatal("TEST_DB_DSN no está definida. Ejecuta las pruebas con: bash scripts/test-api.sh")
	}
	prepararUnaVez.Do(func() {
		nombrePlantilla, errorPlantilla = prepararPlantilla(base)
	})
	if errorPlantilla != nil {
		t.Fatalf("no pude preparar la plantilla: %v", errorPlantilla)
	}
	admin, err := sql.Open("pgx", base)
	if err != nil {
		t.Fatal(err)
	}
	nombre, err := nombreAleatorio("prueba_")
	if err != nil {
		admin.Close()
		t.Fatal(err)
	}
	ctx := context.Background()
	crear := "CREATE DATABASE " + pgx.Identifier{nombre}.Sanitize() +
		" TEMPLATE " + pgx.Identifier{nombrePlantilla}.Sanitize()
	for intento := 1; intento <= 20; intento++ {
		_, err = admin.ExecContext(ctx, crear)
		if err == nil {
			break
		}
		var pgErr *pgconn.PgError
		if !errors.As(err, &pgErr) || pgErr.Code != "55006" || intento == 20 {
			break
		}
		time.Sleep(time.Duration(intento) * 50 * time.Millisecond)
	}
	if err != nil {
		admin.Close()
		t.Fatalf("no pude crear la base: %v", err)
	}
	var db *sql.DB
	t.Cleanup(func() {
		if db != nil {
			db.Close()
		}
		_, err := admin.ExecContext(context.Background(),
			"DROP DATABASE IF EXISTS "+pgx.Identifier{nombre}.Sanitize()+" WITH (FORCE)")
		if err != nil {
			t.Errorf("no pude borrar la base %s: %v", nombre, err)
		}
		admin.Close()
	})
	dsn, err := dsnParaBase(base, nombre)
	if err != nil {
		t.Fatal(err)
	}
	db, err = sql.Open("pgx", dsn)
	if err != nil {
		t.Fatal(err)
	}
	if err = db.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	return db, dsn
}

func prepararPlantilla(base string) (string, error) {
	archivos, err := fs.Glob(migrations.FS, "*.sql")
	if err != nil {
		return "", err
	}
	sort.Strings(archivos)
	h := sha256.New()
	for _, nombre := range archivos {
		contenido, err := fs.ReadFile(migrations.FS, nombre)
		if err != nil {
			return "", err
		}
		h.Write([]byte(nombre))
		h.Write(contenido)
	}
	plantilla := "plantilla_" + hex.EncodeToString(h.Sum(nil))[:12]
	admin, err := sql.Open("pgx", base)
	if err != nil {
		return "", err
	}
	defer admin.Close()
	ctx := context.Background()
	conn, err := admin.Conn(ctx)
	if err != nil {
		return "", err
	}
	defer conn.Close()
	if _, err = conn.ExecContext(ctx, "SELECT pg_advisory_lock($1)", clavePlantilla); err != nil {
		return "", err
	}
	defer conn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", clavePlantilla)
	var existe bool
	if err = conn.QueryRowContext(ctx, "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1)",
		plantilla).Scan(&existe); err != nil {
		return "", err
	}
	if existe {
		return plantilla, nil
	}
	temporal, err := nombreAleatorio("plantilla_tmp_")
	if err != nil {
		return "", err
	}
	if _, err = conn.ExecContext(ctx, "CREATE DATABASE "+pgx.Identifier{temporal}.Sanitize()); err != nil {
		return "", err
	}
	defer conn.ExecContext(context.Background(),
		"DROP DATABASE IF EXISTS "+pgx.Identifier{temporal}.Sanitize()+" WITH (FORCE)")
	dsn, err := dsnParaBase(base, temporal)
	if err != nil {
		return "", err
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		return "", err
	}
	_, err = migrate.Up(ctx, db, migrations.FS)
	cierre := db.Close()
	if err != nil {
		return "", err
	}
	if cierre != nil {
		return "", cierre
	}
	_, err = conn.ExecContext(ctx, "ALTER DATABASE "+pgx.Identifier{temporal}.Sanitize()+
		" RENAME TO "+pgx.Identifier{plantilla}.Sanitize())
	if err != nil {
		return "", err
	}
	return plantilla, nil
}

func nombreAleatorio(prefijo string) (string, error) {
	b := make([]byte, 6)
	if _, err := rand.Read(b); err != nil {
		return "", fmt.Errorf("no pude generar el nombre de la base: %w", err)
	}
	return prefijo + hex.EncodeToString(b), nil
}

func dsnParaBase(base, nombre string) (string, error) {
	u, err := url.Parse(base)
	if err != nil {
		return "", err
	}
	u.Path = "/" + nombre
	u.RawPath = ""
	q := u.Query()
	q.Set("timezone", "UTC")
	u.RawQuery = q.Encode()
	return u.String(), nil
}
