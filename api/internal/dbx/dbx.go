// Package dbx reúne lo que TODOS los módulos de negocio necesitan para hablar con
// PostgreSQL sin repetirlo ni equivocarse: transacciones con reintento ante
// interbloqueo, el bloqueo de unicidad, el limitador de intentos por usuario y los
// ayudantes de listados (escape de LIKE, paginación).
//
// Un módulo nuevo lo usa tal cual en vez de copiar el patrón.
//
//   - tx.go          ConTx / UnaTx y los errores de PostgreSQL (SQLSTATE) que se tratan aparte.
//   - unicidad.go    Unicidad: bloqueo consultivo de transacción con nombre por módulo.
//   - limitador.go   Limitador: ventana fija por id, en memoria, con reloj inyectable.
//   - listados.go    EscaparLike, LeerPaginacion y la página genérica.
//
// Las consultas de este paquete son CONSTANTES (lo exige internal/archtest, que lo
// analiza como al resto del código de producción).
package dbx

import (
	"context"
	"database/sql"
)

// Consultador lo cumplen *sql.DB, *sql.Conn y *sql.Tx: así las mismas funciones
// sirven dentro y fuera de una transacción.
type Consultador interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// Escaneable lo cumplen *sql.Row y *sql.Rows: una función que lee una fila sirve
// para ambos.
type Escaneable interface {
	Scan(dest ...any) error
}

// Iniciador abre transacciones; lo cumplen *sql.DB y *sql.Conn.
type Iniciador interface {
	BeginTx(ctx context.Context, opts *sql.TxOptions) (*sql.Tx, error)
}
