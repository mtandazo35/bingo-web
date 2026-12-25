package registros

// Todo el SQL del módulo: solo lecturas.
const (
	sqlDesdeAuditoria = ` FROM auditoria a
		LEFT JOIN usuarios u ON u.id = a.actor_id
		LEFT JOIN usuarios ou ON a.objetivo_tipo = 'usuario' AND ou.id = a.objetivo_id
		LEFT JOIN eventos oe ON a.objetivo_tipo = 'evento' AND oe.id = a.objetivo_id
		LEFT JOIN roles ro ON a.objetivo_tipo = 'rol' AND ro.id = a.objetivo_id
		WHERE ($1::text = '%%' OR u.nombre || ' ' || u.apellido ILIKE $1 ESCAPE '!' OR u.correo ILIKE $1 ESCAPE '!'
			OR ou.nombre || ' ' || ou.apellido ILIKE $1 ESCAPE '!' OR ou.correo ILIKE $1 ESCAPE '!'
			OR coalesce(oe.titulo, ro.nombre, a.detalle->>'titulo', a.detalle->>'nombre', a.detalle->>'version_hasta') ILIKE $1 ESCAPE '!')
		AND ($2::text = '' OR a.accion = $2) AND ($3::text = '' OR a.objetivo_tipo = $3)
		AND ($4::timestamptz IS NULL OR a.creado_en >= $4) AND ($5::timestamptz IS NULL OR a.creado_en < $5) `

	sqlContarAuditoria = `SELECT count(*)` + sqlDesdeAuditoria
	sqlListarAuditoria = `SELECT a.id, a.actor_id, coalesce(u.nombre || ' ' || u.apellido, ''), a.accion,
		a.objetivo_tipo, a.objetivo_id,
		coalesce(ou.nombre || ' ' || ou.apellido, oe.titulo, ro.nombre, a.detalle->>'titulo', a.detalle->>'nombre', a.detalle->>'version_hasta', ''),
		ou.id IS NOT NULL OR oe.id IS NOT NULL OR ro.id IS NOT NULL, coalesce(a.detalle, 'null'::jsonb)::text, a.ip, a.creado_en` +
		sqlDesdeAuditoria + `ORDER BY a.creado_en DESC, a.id DESC LIMIT $6 OFFSET $7`

	// 'pendiente' es una reserva interna mientras se comprueba la clave: no se enseña.
	sqlDesdeAccesos = ` FROM accesos a LEFT JOIN usuarios u ON u.id = a.usuario_id
		WHERE a.resultado <> 'pendiente'
		AND ($1::text = '%%' OR a.correo ILIKE $1 ESCAPE '!' OR a.ip ILIKE $1 ESCAPE '!'
			OR u.nombre || ' ' || u.apellido ILIKE $1 ESCAPE '!')
		AND ($2::text = '' OR a.resultado = $2
			OR ($2::text = 'fallidos' AND a.resultado NOT IN ('ok', 'salida', 'sesion_revocada')))
		AND ($3::timestamptz IS NULL OR a.creado_en >= $3) AND ($4::timestamptz IS NULL OR a.creado_en < $4) `

	sqlContarAccesos = `SELECT count(*)` + sqlDesdeAccesos
	sqlListarAccesos = `SELECT a.id, a.correo, a.usuario_id, coalesce(u.nombre || ' ' || u.apellido, ''),
		a.resultado, a.motivo, a.ip, a.user_agent, a.creado_en` +
		sqlDesdeAccesos + `ORDER BY a.creado_en DESC, a.id DESC LIMIT $5 OFFSET $6`
)
