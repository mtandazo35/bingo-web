package registros

import (
	"context"
	"database/sql"
	"encoding/json"

	"bingo-web.local/api/internal/auth"
	"bingo-web.local/api/internal/dbx"
)

// Service lee los registros. Comprueba el permiso otra vez, además de la ruta.
type Service struct{ db *sql.DB }

// NewService construye el servicio.
func NewService(db *sql.DB) *Service { return &Service{db: db} }

func patron(texto string) string { return "%" + dbx.EscaparLike(texto) + "%" }

// Auditoria devuelve una página de cambios, del más reciente al más antiguo.
func (s *Service) Auditoria(ctx context.Context, quien auth.Principal, f Filtros) (*dbx.Pagina[Cambio], error) {
	if err := exigir(quien); err != nil {
		return nil, err
	}
	q := patron(f.Texto)
	var total int64
	if err := s.db.QueryRowContext(ctx, sqlContarAuditoria, q, f.Accion, f.Tipo, f.Desde, f.Hasta).Scan(&total); err != nil {
		return nil, err
	}
	filas, err := s.db.QueryContext(ctx, sqlListarAuditoria, q, f.Accion, f.Tipo, f.Desde, f.Hasta,
		f.PageSize, dbx.Desplazamiento(f.Page, f.PageSize))
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var items []Cambio
	for filas.Next() {
		var c Cambio
		var detalle string
		if err := filas.Scan(&c.ID, &c.ActorID, &c.ActorNombre, &c.Accion, &c.ObjetivoTipo, &c.ObjetivoID,
			&c.ObjetivoNombre, &c.ObjetivoExiste, &detalle, &c.IP, &c.CreadoEn); err != nil {
			return nil, err
		}
		c.Detalle, c.CreadoEn = json.RawMessage(detalle), c.CreadoEn.UTC()
		items = append(items, c)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, f.Page, f.PageSize, total), nil
}

// Accesos devuelve una página de entradas, intentos fallidos y cierres de sesión.
func (s *Service) Accesos(ctx context.Context, quien auth.Principal, f Filtros) (*dbx.Pagina[Acceso], error) {
	if err := exigir(quien); err != nil {
		return nil, err
	}
	q := patron(f.Texto)
	var total int64
	if err := s.db.QueryRowContext(ctx, sqlContarAccesos, q, f.Resultado, f.Desde, f.Hasta).Scan(&total); err != nil {
		return nil, err
	}
	filas, err := s.db.QueryContext(ctx, sqlListarAccesos, q, f.Resultado, f.Desde, f.Hasta,
		f.PageSize, dbx.Desplazamiento(f.Page, f.PageSize))
	if err != nil {
		return nil, err
	}
	defer filas.Close()
	var items []Acceso
	for filas.Next() {
		var a Acceso
		if err := filas.Scan(&a.ID, &a.Correo, &a.UsuarioID, &a.Nombre, &a.Resultado, &a.Motivo, &a.IP,
			&a.UserAgent, &a.CreadoEn); err != nil {
			return nil, err
		}
		a.CreadoEn = a.CreadoEn.UTC()
		items = append(items, a)
	}
	if err := filas.Err(); err != nil {
		return nil, err
	}
	return dbx.NuevaPagina(items, f.Page, f.PageSize, total), nil
}
