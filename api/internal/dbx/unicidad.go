package dbx

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// SQLTomarBloqueo adquiere un bloqueo consultivo de transacción.
const SQLTomarBloqueo = `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`

// EsperaBloqueo es el plazo máximo para adquirir un bloqueo de unicidad.
const EsperaBloqueo = 8 * time.Second

// ErrBloqueoOcupado indica que el bloqueo de unicidad excedió el plazo.
var ErrBloqueoOcupado = errors.New("dbx: el bloqueo de unicidad sigue ocupado")

const sqlBloqueoOcupado = "55P03"

// Unicidad serializa escrituras que comparten un nombre lógico.
type Unicidad struct {
	db     *sql.DB
	nombre string
	espera time.Duration
}

// NuevaUnicidad crea el bloqueo lógico de un módulo.
func NuevaUnicidad(db *sql.DB, nombre string) *Unicidad {
	return &Unicidad{db: db, nombre: nombre, espera: EsperaBloqueo}
}

// Con toma el bloqueo al comienzo de la transacción y ejecuta fn.
func (u *Unicidad) Con(ctx context.Context, fn func(tx *sql.Tx) error) error {
	return ConTx(ctx, u.db, func(tx *sql.Tx) error {
		var anterior string
		if err := tx.QueryRowContext(ctx, `SELECT current_setting('lock_timeout')`).Scan(&anterior); err != nil {
			return err
		}
		plazo := fmt.Sprintf("%dms", u.espera.Milliseconds())
		var configurado string
		if err := tx.QueryRowContext(
			ctx, `SELECT set_config('lock_timeout', $1, true)`, plazo,
		).Scan(&configurado); err != nil {
			return err
		}
		if err := tx.QueryRowContext(ctx, SQLTomarBloqueo, u.nombre).Scan(new(any)); err != nil {
			if esCodigoPostgres(err, sqlBloqueoOcupado) {
				return ErrBloqueoOcupado
			}
			return err
		}
		if err := tx.QueryRowContext(
			ctx, `SELECT set_config('lock_timeout', $1, true)`, anterior,
		).Scan(&configurado); err != nil {
			return err
		}
		return fn(tx)
	})
}
