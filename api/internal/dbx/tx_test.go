package dbx

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"

	"bingo-web.local/api/internal/testsupport"
	"github.com/jackc/pgx/v5/pgconn"
)

func TestErroresPostgres_Clasificacion(t *testing.T) {
	casos := []struct {
		codigo string
		dead   bool
		dup    bool
		fk     bool
	}{
		{codigo: "40P01", dead: true},
		{codigo: "40001", dead: true},
		{codigo: "23505", dup: true},
		{codigo: "23503", fk: true},
	}
	for _, caso := range casos {
		for _, envuelto := range []bool{false, true} {
			err := error(&pgconn.PgError{Code: caso.codigo})
			if envuelto {
				err = fmt.Errorf("x: %w", err)
			}
			if EsInterbloqueo(err) != caso.dead || EsClaveDuplicada(err) != caso.dup ||
				EsViolacionClaveForanea(err) != caso.fk {
				t.Errorf("clasificación incorrecta para %s envuelto=%v", caso.codigo, envuelto)
			}
		}
	}
	for _, err := range []error{nil, errors.New("x"), &pgconn.PgError{Code: "42P01"}} {
		if EsInterbloqueo(err) || EsClaveDuplicada(err) || EsViolacionClaveForanea(err) {
			t.Errorf("error inesperado clasificado: %v", err)
		}
	}
}

func TestErroresPostgres_Reales(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	_, err := db.ExecContext(ctx, `CREATE TABLE padre (id int PRIMARY KEY, nombre text UNIQUE)`)
	if err != nil {
		t.Fatal(err)
	}
	_, err = db.ExecContext(ctx, `CREATE TABLE hija (id int PRIMARY KEY, padre_id int NOT NULL REFERENCES padre(id))`)
	if err != nil {
		t.Fatal(err)
	}
	db.ExecContext(ctx, `INSERT INTO padre VALUES (1, 'x')`)
	db.ExecContext(ctx, `INSERT INTO hija VALUES (1, 1)`)
	if _, err = db.ExecContext(ctx, `INSERT INTO padre VALUES (2, 'x')`); !EsClaveDuplicada(err) {
		t.Fatalf("duplicado: %v", err)
	}
	if _, err = db.ExecContext(ctx, `INSERT INTO hija VALUES (2, 99)`); !EsViolacionClaveForanea(err) {
		t.Fatalf("hija huérfana: %v", err)
	}
	if _, err = db.ExecContext(ctx, `DELETE FROM padre WHERE id = 1`); !EsViolacionClaveForanea(err) {
		t.Fatalf("borrado de padre: %v", err)
	}
}

func TestConTx_CommitRollbackYReadCommitted(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	db.ExecContext(ctx, `CREATE TABLE tx_prueba (id int PRIMARY KEY)`)
	if err := ConTx(ctx, db, func(tx *sql.Tx) error {
		var nivel string
		if err := tx.QueryRowContext(ctx, `SHOW transaction_isolation`).Scan(&nivel); err != nil {
			return err
		}
		if nivel != "read committed" {
			t.Fatalf("aislamiento=%q", nivel)
		}
		_, err := tx.ExecContext(ctx, `INSERT INTO tx_prueba VALUES (1)`)
		return err
	}); err != nil {
		t.Fatal(err)
	}
	var n int
	db.QueryRowContext(ctx, `SELECT count(*) FROM tx_prueba`).Scan(&n)
	if n != 1 {
		t.Fatalf("fila confirmada=%d", n)
	}
	fallo := errors.New("fallo fn")
	err := ConTx(ctx, db, func(tx *sql.Tx) error {
		tx.ExecContext(ctx, `INSERT INTO tx_prueba VALUES (2)`)
		return fallo
	})
	if !errors.Is(err, fallo) {
		t.Fatalf("error fn alterado: %v", err)
	}
	db.QueryRowContext(ctx, `SELECT count(*) FROM tx_prueba`).Scan(&n)
	if n != 1 {
		t.Fatalf("rollback dejó %d filas", n)
	}
}

func TestConTx_ReintentosSinteticos(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	calls := 0
	err := ConTx(ctx, db, func(*sql.Tx) error {
		calls++
		if calls < 3 {
			return &pgconn.PgError{Code: "40P01"}
		}
		return nil
	})
	if err != nil || calls != 3 {
		t.Fatalf("err=%v llamadas=%d", err, calls)
	}
	calls = 0
	err = ConTx(ctx, db, func(*sql.Tx) error {
		calls++
		return fmt.Errorf("envuelto: %w", &pgconn.PgError{Code: "40001"})
	})
	if calls != IntentosPorInterbloqueo || !EsInterbloqueo(err) {
		t.Fatalf("err=%v llamadas=%d", err, calls)
	}
	calls = 0
	ConTx(ctx, db, func(*sql.Tx) error {
		calls++
		return &pgconn.PgError{Code: "23505"}
	})
	if calls != 1 {
		t.Fatalf("duplicado reintentado %d veces", calls)
	}
}

func TestConTx_InterbloqueoReal(t *testing.T) {
	db := testsupport.NuevaBD(t)
	ctx := context.Background()
	db.ExecContext(ctx, `CREATE TABLE bloqueadas (id int PRIMARY KEY, valor int)`)
	db.ExecContext(ctx, `INSERT INTO bloqueadas VALUES (101, 0), (102, 0)`)
	var barrera sync.WaitGroup
	barrera.Add(2)
	var ejecuciones atomic.Int32
	errores := make(chan error, 2)
	for lado := 0; lado < 2; lado++ {
		lado := lado
		go func() {
			primero, segundo := 101, 102
			if lado == 1 {
				primero, segundo = segundo, primero
			}
			var primerIntento atomic.Bool
			err := ConTx(ctx, db, func(tx *sql.Tx) error {
				ejecuciones.Add(1)
				if _, err := tx.ExecContext(ctx, `SELECT id FROM bloqueadas WHERE id = $1 FOR UPDATE`, primero); err != nil {
					return err
				}
				if primerIntento.CompareAndSwap(false, true) {
					barrera.Done()
					barrera.Wait()
				}
				_, err := tx.ExecContext(ctx, `SELECT id FROM bloqueadas WHERE id = $1 FOR UPDATE`, segundo)
				return err
			})
			errores <- err
		}()
	}
	for i := 0; i < 2; i++ {
		if err := <-errores; err != nil {
			t.Fatal(err)
		}
	}
	// Lo que se garantiza es que las DOS transacciones terminan bien. Lo normal son 3 ejecuciones (las dos primeras y
	// la repetición de la víctima); con la suite entera en paralelo el reintento puede volver a chocar una vez más.
	if n := ejecuciones.Load(); n < 3 || n > 4 {
		t.Fatalf("ejecuciones=%d; se esperaban 3 (o 4 si el reintento vuelve a chocar)", n)
	}
}
