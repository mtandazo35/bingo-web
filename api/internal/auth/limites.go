package auth

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// EdadMaximaPendiente limita cuánto tiempo cuenta una reserva sin cerrar.
const EdadMaximaPendiente = 2 * time.Minute

const (
	sqlContarIP = `SELECT COUNT(*) FROM accesos WHERE ip_clave = $3 AND creado_en > $1
		AND resultado NOT IN ('ok', 'salida', 'sesion_revocada') AND (resultado <> 'pendiente' OR creado_en > $2)`
	sqlContarPar = `SELECT COUNT(*) FROM accesos
		WHERE correo = $3 AND ip_clave = $4 AND creado_en > $1
		AND resultado NOT IN ('ok', 'salida', 'sesion_revocada') AND (resultado <> 'pendiente' OR creado_en > $2)`
	sqlContarCorreo = `SELECT COUNT(*) FROM accesos WHERE correo = $3 AND creado_en > $1
		AND resultado NOT IN ('ok', 'salida', 'sesion_revocada') AND (resultado <> 'pendiente' OR creado_en > $2)`
	sqlSalidaIP = `SELECT CEIL(EXTRACT(EPOCH FROM
		((creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END) - $3)))::bigint
		FROM accesos WHERE creado_en > $4 AND resultado NOT IN ('ok', 'salida', 'sesion_revocada')
		AND (resultado <> 'pendiente' OR creado_en > $5) AND ip_clave = $6
		ORDER BY creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END, id
		LIMIT 1 OFFSET $7`
	sqlSalidaPar = `SELECT CEIL(EXTRACT(EPOCH FROM
		((creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END) - $3)))::bigint
		FROM accesos WHERE creado_en > $4 AND resultado NOT IN ('ok', 'salida', 'sesion_revocada')
		AND (resultado <> 'pendiente' OR creado_en > $5)
		AND correo = $6 AND ip_clave = $7
		ORDER BY creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END, id
		LIMIT 1 OFFSET $8`
	sqlSalidaCorreo = `SELECT CEIL(EXTRACT(EPOCH FROM
		((creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END) - $3)))::bigint
		FROM accesos WHERE creado_en > $4 AND resultado NOT IN ('ok', 'salida', 'sesion_revocada')
		AND (resultado <> 'pendiente' OR creado_en > $5) AND correo = $6
		ORDER BY creado_en + CASE WHEN resultado = 'pendiente'
		THEN make_interval(secs => $1) ELSE make_interval(secs => $2) END, id
		LIMIT 1 OFFSET $7`
)

type regla int

const (
	reglaIP regla = iota
	reglaPar
	reglaCorreo
)

var todasLasReglas = [...]regla{reglaIP, reglaPar, reglaCorreo}

func (s *Service) maximo(r regla) int {
	switch r {
	case reglaIP:
		return s.cfg.LoginMaxFallosIP
	case reglaPar:
		return s.cfg.LoginMaxFallosCorreoIP
	default:
		return s.cfg.LoginMaxFallosCorreo
	}
}

type origen struct {
	ipClave string
	correo  string
}

type periodo struct {
	ahora     time.Time
	desde     time.Time
	pendDesde time.Time
}

func (s *Service) periodoDe(ahora time.Time) periodo {
	return periodo{
		ahora: ahora, desde: ahora.Add(-s.cfg.LoginVentana),
		pendDesde: ahora.Add(-EdadMaximaPendiente),
	}
}

func (s *Service) contar(ctx context.Context, r regla, o origen, p periodo) (int, error) {
	var (
		n   int
		err error
	)
	switch r {
	case reglaIP:
		err = s.db.QueryRowContext(ctx, sqlContarIP,
			p.desde, p.pendDesde, o.ipClave).Scan(&n)
	case reglaPar:
		err = s.db.QueryRowContext(ctx, sqlContarPar,
			p.desde, p.pendDesde, o.correo, o.ipClave).Scan(&n)
	default:
		err = s.db.QueryRowContext(ctx, sqlContarCorreo,
			p.desde, p.pendDesde, o.correo).Scan(&n)
	}
	return n, err
}

func (s *Service) segundosHastaSalir(
	ctx context.Context, r regla, o origen, p periodo, salto int,
) (int, error) {
	segPend := int(EdadMaximaPendiente / time.Second)
	segFallo := int(s.cfg.LoginVentana / time.Second)
	var (
		seg int
		err error
	)
	switch r {
	case reglaIP:
		err = s.db.QueryRowContext(ctx, sqlSalidaIP, segPend, segFallo, p.ahora,
			p.desde, p.pendDesde, o.ipClave, salto).Scan(&seg)
	case reglaPar:
		err = s.db.QueryRowContext(ctx, sqlSalidaPar, segPend, segFallo, p.ahora,
			p.desde, p.pendDesde, o.correo, o.ipClave, salto).Scan(&seg)
	default:
		err = s.db.QueryRowContext(ctx, sqlSalidaCorreo, segPend, segFallo, p.ahora,
			p.desde, p.pendDesde, o.correo, salto).Scan(&seg)
	}
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return 1, nil
		}
		return 0, err
	}
	if seg < 1 {
		seg = 1
	}
	return seg, nil
}

func (s *Service) reglasSuperadas(ctx context.Context, o origen, ahora time.Time) ([]regla, error) {
	p := s.periodoDe(ahora)
	var superadas []regla
	for _, r := range todasLasReglas {
		n, err := s.contar(ctx, r, o, p)
		if err != nil {
			return nil, err
		}
		if n >= s.maximo(r) {
			superadas = append(superadas, r)
		}
	}
	return superadas, nil
}

func (s *Service) esperaHasta(
	ctx context.Context, reglas []regla, o origen, ahora time.Time,
) (time.Duration, error) {
	p := s.periodoDe(ahora)
	espera := time.Second
	for _, r := range reglas {
		k, err := s.contar(ctx, r, o, p)
		if err != nil {
			return 0, err
		}
		m := s.maximo(r)
		if k < m {
			continue
		}
		seg, err := s.segundosHastaSalir(ctx, r, o, p, k-m)
		if err != nil {
			return 0, err
		}
		if time.Duration(seg)*time.Second > espera {
			espera = time.Duration(seg) * time.Second
		}
	}
	return espera, nil
}
