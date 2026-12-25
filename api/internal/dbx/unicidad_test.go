package dbx

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sync/atomic"
	"testing"
	"time"

	"bingo-web.local/api/internal/testsupport"
	"github.com/jackc/pgx/v5/pgconn"
)

func TestUnicidad_SerializaYConfirmaAntesDeLiberar(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	if _, err := db.ExecContext(ctx, `CREATE TABLE nombres (nombre text)`); err != nil {
		t.Fatal(err)
	}
	u := NuevaUnicidad(db, "test:serializa")
	var activos atomic.Int32
	var maximos atomic.Int32
	entradoA := make(chan struct{})
	liberarA := make(chan struct{})
	terminoA := make(chan error, 1)
	go func() {
		terminoA <- u.Con(ctx, func(tx *sql.Tx) error {
			actualizarMaximo(&activos, &maximos)
			defer activos.Add(-1)
			_, err := tx.ExecContext(ctx, `INSERT INTO nombres VALUES ('x')`)
			close(entradoA)
			<-liberarA
			return err
		})
	}()
	<-entradoA
	entradoB := make(chan struct{})
	terminoB := make(chan error, 1)
	cuentaB := make(chan int, 1)
	go func() {
		terminoB <- u.Con(ctx, func(tx *sql.Tx) error {
			actualizarMaximo(&activos, &maximos)
			defer activos.Add(-1)
			close(entradoB)
			var n int
			err := tx.QueryRowContext(ctx, `SELECT count(*) FROM nombres`).Scan(&n)
			cuentaB <- n
			return err
		})
	}()
	esperarBloqueoAdvisory(t, db)
	select {
	case <-entradoB:
		t.Fatal("B entró antes de liberar A")
	default:
	}
	close(liberarA)
	if err := <-terminoA; err != nil {
		t.Fatal(err)
	}
	if err := <-terminoB; err != nil {
		t.Fatal(err)
	}
	if n := <-cuentaB; n != 1 {
		t.Fatalf("B vio %d filas; esperaba la confirmada por A", n)
	}
	if maximos.Load() != 1 {
		t.Fatalf("máximo simultáneo=%d", maximos.Load())
	}
}

func actualizarMaximo(activos, maximos *atomic.Int32) {
	actual := activos.Add(1)
	for anterior := maximos.Load(); anterior < actual; anterior = maximos.Load() {
		if maximos.CompareAndSwap(anterior, actual) {
			return
		}
	}
}

func TestUnicidad_PlazoYLiberacionTrasError(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	u := NuevaUnicidad(db, "test:plazo")
	u.espera = 200 * time.Millisecond
	otra, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	var tomado any
	if err := otra.QueryRowContext(ctx, SQLTomarBloqueo, "test:plazo").Scan(&tomado); err != nil {
		t.Fatal(err)
	}
	var llamada atomic.Bool
	err = u.Con(ctx, func(*sql.Tx) error {
		llamada.Store(true)
		return nil
	})
	if !errors.Is(err, ErrBloqueoOcupado) || llamada.Load() {
		t.Fatalf("err=%v fn=%v", err, llamada.Load())
	}
	otra.Rollback()
	falla := errors.New("fallo callback")
	err = u.Con(ctx, func(*sql.Tx) error { return falla })
	if !errors.Is(err, falla) {
		t.Fatalf("error callback alterado: %v", err)
	}
	if err := u.Con(ctx, func(*sql.Tx) error { return nil }); err != nil {
		t.Fatalf("bloqueo retenido tras error: %v", err)
	}
}

func TestUnicidad_NombresDistintosYLockTimeout(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	uA := NuevaUnicidad(db, "test:a")
	uA.espera = 200 * time.Millisecond
	uB := NuevaUnicidad(db, "test:b")
	dentro := make(chan struct{})
	liberar := make(chan struct{})
	done := make(chan error, 1)
	go func() {
		done <- uA.Con(ctx, func(*sql.Tx) error {
			close(dentro)
			<-liberar
			return nil
		})
	}()
	<-dentro
	if err := uB.Con(ctx, func(tx *sql.Tx) error {
		var fuera, dentro string
		if err := db.QueryRowContext(ctx, `SHOW lock_timeout`).Scan(&fuera); err != nil {
			return err
		}
		if err := tx.QueryRowContext(ctx, `SHOW lock_timeout`).Scan(&dentro); err != nil {
			return err
		}
		if dentro != fuera {
			return fmt.Errorf("lock_timeout fn=%s fuera=%s", dentro, fuera)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	close(liberar)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
}

func TestUnicidad_ReintentaInterbloqueo(t *testing.T) {
	db := testsupport.NuevaBD(t)
	u := NuevaUnicidad(db, "test:retry")
	var llamadas atomic.Int32
	err := u.Con(context.Background(), func(*sql.Tx) error {
		if llamadas.Add(1) == 1 {
			return &pgconn.PgError{Code: "40P01"}
		}
		return nil
	})
	if err != nil || llamadas.Load() != 2 {
		t.Fatalf("err=%v llamadas=%d", err, llamadas.Load())
	}
}

func esperarBloqueoAdvisory(t *testing.T, db *sql.DB) {
	t.Helper()
	limite := time.Now().Add(5 * time.Second)
	for time.Now().Before(limite) {
		var n int
		if err := db.QueryRow(
			`SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND NOT granted`,
		).Scan(&n); err != nil {
			t.Fatal(err)
		}
		if n > 0 {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("no apareció un bloqueo consultivo en espera")
}
