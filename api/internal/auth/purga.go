package auth

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

var (
	RetencionAccesos    = 90 * 24 * time.Hour
	RetencionSesiones   = 7 * 24 * time.Hour
	RetencionPendientes = 10 * time.Minute
	tamanoLote          = 1000
)

const (
	sqlPurgarAccesosPendientes = `DELETE FROM accesos WHERE id IN
		(SELECT id FROM accesos WHERE resultado = 'pendiente' AND creado_en < $1 LIMIT $2)`
	sqlPurgarAccesos = `DELETE FROM accesos WHERE id IN
		(SELECT id FROM accesos WHERE creado_en < $1 LIMIT $2)`
	sqlPurgarSesiones = `DELETE FROM sesiones WHERE id IN
		(SELECT id FROM sesiones WHERE expira_en < $1 OR revocada_en < $1
		OR ultimo_uso < $2 LIMIT $3)`
)

// Purgar borra accesos y sesiones vencidos por lotes acotados.
func (s *Service) Purgar(ctx context.Context) (accesos int64, sesiones int64, err error) {
	ahora := s.ahoraUTC()
	pendiente := ahora.Add(-RetencionPendientes)
	acceso := ahora.Add(-RetencionAccesos)
	sesion := ahora.Add(-RetencionSesiones)
	inactividad := ahora.Add(-s.cfg.SesionInactividad - RetencionSesiones)
	for {
		if err := ctx.Err(); err != nil {
			return accesos, sesiones, err
		}
		cuenta, err := purgarLote(ctx, s.db, true, pendiente, tamanoLote)
		if err != nil {
			return accesos, sesiones, fmt.Errorf("purgar accesos pendientes: %w", err)
		}
		accesos += cuenta
		if cuenta == 0 {
			break
		}
	}
	for {
		if err := ctx.Err(); err != nil {
			return accesos, sesiones, err
		}
		cuenta, err := purgarLote(ctx, s.db, false, acceso, tamanoLote)
		if err != nil {
			return accesos, sesiones, fmt.Errorf("purgar accesos: %w", err)
		}
		accesos += cuenta
		if cuenta == 0 {
			break
		}
	}
	for {
		if err := ctx.Err(); err != nil {
			return accesos, sesiones, err
		}
		resultado, err := s.db.ExecContext(ctx, sqlPurgarSesiones, sesion, inactividad, tamanoLote)
		if err != nil {
			return accesos, sesiones, fmt.Errorf("purgar sesiones: %w", err)
		}
		cuenta, err := resultado.RowsAffected()
		if err != nil {
			return accesos, sesiones, fmt.Errorf("contar sesiones purgadas: %w", err)
		}
		sesiones += cuenta
		if cuenta == 0 {
			break
		}
	}
	return accesos, sesiones, nil
}

// purgarLote borra un lote de accesos: solo las reservas 'pendiente' huérfanas (pendientes = true) o cualquier
// acceso vencido. La consulta se elige entre dos constantes (archtest exige que el SQL sea constante).
func purgarLote(ctx context.Context, db sqlExecer, pendientes bool, limite time.Time, lote int) (int64, error) {
	var resultado sql.Result
	var err error
	if pendientes {
		resultado, err = db.ExecContext(ctx, sqlPurgarAccesosPendientes, limite, lote)
	} else {
		resultado, err = db.ExecContext(ctx, sqlPurgarAccesos, limite, lote)
	}
	if err != nil {
		return 0, err
	}
	return resultado.RowsAffected()
}

type sqlExecer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// IniciarPurga ejecuta una purga inmediata y luego la repite hasta cancelar ctx.
func (s *Service) IniciarPurga(ctx context.Context, cada time.Duration) {
	go func() {
		ticker := time.NewTicker(cada)
		defer ticker.Stop()
		for {
			accesos, sesiones, err := s.Purgar(ctx)
			if err != nil {
				if ctx.Err() != nil {
					return
				}
				s.log.Error("falló la purga de registros", "error", err)
			} else {
				s.log.Info("purga de registros completada", "accesos", accesos, "sesiones", sesiones)
			}
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}
