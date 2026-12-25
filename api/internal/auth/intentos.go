package auth

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

type ejecutor interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

func contextoDeCierre(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
}

func (s *Service) reservarIntento(
	ctx context.Context, correo, ip, ipClave, ua string, cuando time.Time,
) (int64, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	fin, cancelar := contextoDeCierre(ctx)
	defer cancelar()
	var id int64
	err := s.db.QueryRowContext(fin,
		`INSERT INTO accesos (correo, ip, ip_clave, user_agent, resultado, creado_en)
		 VALUES ($1, $2, $3, $4, 'pendiente', $5) RETURNING id`,
		NormalizarCorreo(correo), recortarRunas(ip, maxIP),
		recortarRunas(ipClave, maxIP), recortarRunas(ua, maxUserAgent), cuando,
	).Scan(&id)
	if err != nil {
		s.liberarPorHuellas(ctx, NormalizarCorreo(correo),
			recortarRunas(ip, maxIP), recortarRunas(ua, maxUserAgent), cuando)
		return 0, fmt.Errorf("reservar intento: %w", err)
	}
	return id, nil
}

func (s *Service) liberarPorHuellas(ctx context.Context, correo, ip, ua string, cuando time.Time) {
	fin, cancelar := contextoDeCierre(ctx)
	defer cancelar()
	_, _ = s.db.ExecContext(fin,
		`DELETE FROM accesos WHERE id = (SELECT id FROM accesos
		 WHERE resultado = 'pendiente' AND correo = $1 AND ip = $2
		 AND user_agent = $3 AND creado_en = $4 ORDER BY id DESC LIMIT 1)`,
		correo, ip, ua, cuando)
}

func (s *Service) cerrarIntento(
	ctx context.Context, ex ejecutor, id, usuarioID int64, correo, resultado string,
) error {
	fin, cancelar := contextoDeCierre(ctx)
	defer cancelar()
	_, err := ex.ExecContext(fin,
		`UPDATE accesos SET usuario_id = $1, correo = $2, resultado = $3 WHERE id = $4`,
		sql.NullInt64{Int64: usuarioID, Valid: usuarioID != 0}, NormalizarCorreo(correo),
		resultado, id)
	if err != nil {
		return fmt.Errorf("anotar resultado del acceso: %w", err)
	}
	return nil
}

func (s *Service) borrarIntento(ctx context.Context, ex ejecutor, id int64) error {
	fin, cancelar := contextoDeCierre(ctx)
	defer cancelar()
	_, err := ex.ExecContext(fin, `DELETE FROM accesos WHERE id = $1`, id)
	if err != nil {
		return fmt.Errorf("borrar intento: %w", err)
	}
	return nil
}
