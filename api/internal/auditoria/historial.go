package auditoria

// Lectura paginada del historial de un objetivo (GET /api/<recurso>/{id}/historial).

import (
	"context"
	"database/sql"
	"encoding/json"
	"time"

	"bingo-web.local/api/internal/dbx"
)

const sqlContarHistorial = `SELECT count(*) FROM auditoria
	WHERE objetivo_tipo = $1 AND objetivo_id = $2`

const sqlLeerHistorial = `SELECT id, actor_id, accion, detalle, ip, creado_en
	FROM auditoria WHERE objetivo_tipo = $1 AND objetivo_id = $2
	ORDER BY creado_en DESC, id DESC LIMIT $3 OFFSET $4`

// Registro es una fila del historial de un objetivo.
type Registro struct {
	ID       int64           `json:"id"`
	ActorID  *int64          `json:"actor_id"`
	Accion   string          `json:"accion"`
	Detalle  json.RawMessage `json:"detalle"`
	IP       string          `json:"ip"`
	CreadoEn string          `json:"creado_en"`
}

// PaginaHistorial es una página del historial con la forma del contrato.
type PaginaHistorial = dbx.Pagina[Registro]

// Historial devuelve eventos del objetivo del más reciente al más antiguo.
func Historial(
	ctx context.Context,
	q dbx.Consultador,
	tipo string,
	id int64,
	page, pageSize int,
) (*PaginaHistorial, error) {
	if !etiquetaValida(tipo, MaxObjetivoTipo) || id <= 0 ||
		!dbx.PaginacionValida(page, pageSize) {
		return nil, ErrEventoInvalido
	}
	var total int64
	if err := q.QueryRowContext(ctx, sqlContarHistorial, tipo, id).Scan(&total); err != nil {
		return nil, err
	}
	rows, err := q.QueryContext(ctx, sqlLeerHistorial, tipo, id, pageSize,
		dbx.Desplazamiento(page, pageSize))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]Registro, 0)
	for rows.Next() {
		var registro Registro
		var actor sql.NullInt64
		var detalle sql.NullString
		var creado time.Time
		if err := rows.Scan(&registro.ID, &actor, &registro.Accion,
			&detalle, &registro.IP, &creado); err != nil {
			return nil, err
		}
		if actor.Valid {
			registro.ActorID = &actor.Int64
		}
		registro.Detalle = json.RawMessage("null")
		if detalle.Valid {
			registro.Detalle = json.RawMessage(detalle.String)
		}
		registro.CreadoEn = creado.UTC().Format(time.RFC3339)
		items = append(items, registro)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, page, pageSize, total), nil
}
