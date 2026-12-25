package dbx

import (
	"context"
	"database/sql"
	"errors"

	"github.com/jackc/pgx/v5/pgconn"
)

// IntentosPorInterbloqueo es el máximo de ejecuciones ante interbloqueos.
const IntentosPorInterbloqueo = 3

const (
	// sqlstateInterbloqueo identifica interbloqueos y fallos de serialización.
	sqlstateInterbloqueo  = "40P01"
	sqlstateSerializacion = "40001"
	// sqlstateClaveDuplicada identifica violaciones de unicidad.
	sqlstateClaveDuplicada = "23505"
	// sqlstateClaveForanea identifica violaciones de clave foránea.
	sqlstateClaveForanea = "23503"
)

// ConTx reintenta la transacción ante interbloqueos; fn puede ejecutarse varias veces.
func ConTx(ctx context.Context, ini Iniciador, fn func(tx *sql.Tx) error) error {
	var err error
	for i := 0; i < IntentosPorInterbloqueo; i++ {
		if err = UnaTx(ctx, ini, fn); !EsInterbloqueo(err) {
			return err
		}
	}
	return err
}

// UnaTx ejecuta fn en una transacción READ COMMITTED.
func UnaTx(ctx context.Context, ini Iniciador, fn func(tx *sql.Tx) error) error {
	tx, err := ini.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelReadCommitted})
	if err != nil {
		return err
	}
	defer tx.Rollback() //nolint:errcheck // tras Commit devuelve ErrTxDone, sin efecto
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit()
}

func esCodigoPostgres(err error, codigo string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == codigo
}

// EsInterbloqueo indica interbloqueo o fallo de serialización.
func EsInterbloqueo(err error) bool {
	return esCodigoPostgres(err, sqlstateInterbloqueo) ||
		esCodigoPostgres(err, sqlstateSerializacion)
}

// EsClaveDuplicada indica una violación de unicidad.
func EsClaveDuplicada(err error) bool {
	return esCodigoPostgres(err, sqlstateClaveDuplicada)
}

// EsViolacionClaveForanea indica una violación de clave foránea.
func EsViolacionClaveForanea(err error) bool {
	return esCodigoPostgres(err, sqlstateClaveForanea)
}
