package actualizacion

// Todo el SQL del módulo.
const (
	sqlColumnas = `SELECT a.id, a.version_desde, a.version_hasta, a.pedido_por, coalesce(u.nombre || ' ' || u.apellido, ''),
		a.origen, a.inicio, a.fin, coalesce(a.resultado, ''), a.paso_fallido, a.mensaje, a.respaldo
		FROM actualizaciones a LEFT JOIN usuarios u ON u.id = a.pedido_por `

	sqlContar  = `SELECT count(*) FROM actualizaciones`
	sqlListar  = sqlColumnas + `ORDER BY a.inicio DESC, a.id DESC LIMIT $1 OFFSET $2`
	sqlAbierta = `SELECT codigo, version_desde, version_hasta, inicio FROM actualizaciones WHERE fin IS NULL`

	sqlPedir = `INSERT INTO actualizaciones (codigo, version_desde, version_hasta, pedido_por, origen)
		VALUES ($1, $2, $3, $4, 'panel') RETURNING id`
	sqlCerrar = `UPDATE actualizaciones SET fin = $2, resultado = $3, paso_fallido = $4, mensaje = $5, respaldo = $6
		WHERE codigo = $1 AND fin IS NULL RETURNING id, version_desde, version_hasta`
	// Una lanzada por consola no tiene fila hasta que se lee su resultado.
	sqlAnotar = `INSERT INTO actualizaciones
		(codigo, version_desde, version_hasta, origen, inicio, fin, resultado, paso_fallido, mensaje, respaldo)
		VALUES ($1, $2, $3, 'comando', $4, $5, $6, $7, $8, $9) ON CONFLICT (codigo) DO NOTHING RETURNING id`
)
