package eventos

// Todo el SQL del módulo. Las hojas se cuentan por evento con la clave primaria de hojas.
const (
	sqlColumnas = `SELECT e.id, e.titulo, e.subtitulo, e.organizador, e.lugar, coalesce(to_char(e.fecha, 'YYYY-MM-DD'), ''),
		e.hora, e.valor, e.nota, e.centro, to_jsonb(e.premios), e.color, e.tablas_por_hoja, to_jsonb(e.figuras),
		e.numero_inicial, e.archivado, e.logo IS NOT NULL, h.total, h.ultimo, e.creado_en, e.actualizado_en
		FROM eventos e
		CROSS JOIN LATERAL (SELECT count(*) AS total, coalesce(max(numero), 0) AS ultimo
			FROM hojas WHERE evento_id = e.id) h `

	sqlLeer   = sqlColumnas + `WHERE e.id = $1`
	sqlListar = sqlColumnas + `WHERE e.archivado = $1
		AND (e.titulo ILIKE $2 ESCAPE '!' OR e.organizador ILIKE $2 ESCAPE '!' OR e.lugar ILIKE $2 ESCAPE '!')
		ORDER BY e.id DESC LIMIT $3 OFFSET $4`
	sqlContar = `SELECT count(*) FROM eventos e WHERE e.archivado = $1
		AND (e.titulo ILIKE $2 ESCAPE '!' OR e.organizador ILIKE $2 ESCAPE '!' OR e.lugar ILIKE $2 ESCAPE '!')`

	sqlBloquear = `SELECT id FROM eventos WHERE id = $1 FOR UPDATE`

	sqlEnJuego = `SELECT EXISTS (SELECT 1 FROM partidas WHERE evento_id = $1 AND abierta)`

	sqlInsertar = `INSERT INTO eventos (titulo, subtitulo, organizador, lugar, fecha, hora, valor, nota, centro,
		premios, color, tablas_por_hoja, figuras, numero_inicial)
		VALUES ($1, $2, $3, $4, nullif($5, '')::date, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING id`
	sqlActualizar = `UPDATE eventos SET titulo = $2, subtitulo = $3, organizador = $4, lugar = $5,
		fecha = nullif($6, '')::date, hora = $7, valor = $8, nota = $9, centro = $10, premios = $11, color = $12,
		tablas_por_hoja = $13, figuras = $14, numero_inicial = $15, actualizado_en = now() WHERE id = $1`
	sqlCopiarLogo = `UPDATE eventos SET logo = (SELECT logo FROM eventos WHERE id = $2) WHERE id = $1`
	sqlArchivar   = `UPDATE eventos SET archivado = $2, actualizado_en = now() WHERE id = $1`
	sqlEliminar   = `DELETE FROM eventos WHERE id = $1`
	sqlPonerLogo  = `UPDATE eventos SET logo = $2, actualizado_en = now() WHERE id = $1`
	sqlLeerLogo   = `SELECT logo FROM eventos WHERE id = $1`

	sqlHuellas          = `SELECT huella FROM cartones WHERE evento_id = $1`
	sqlCodigos          = `SELECT codigo FROM hojas WHERE evento_id = $1`
	sqlInsertarHojas    = `INSERT INTO hojas (evento_id, numero, codigo) SELECT $1, * FROM unnest($2::int[], $3::text[])`
	sqlInsertarCartones = `INSERT INTO cartones (evento_id, hoja_numero, posicion, numeros, huella)
		SELECT $1, * FROM unnest($2::int[], $3::smallint[], $4::bytea[], $5::bytea[])`
	sqlLeerHojas = `SELECT h.numero, h.codigo, c.numeros FROM hojas h
		JOIN cartones c ON c.evento_id = h.evento_id AND c.hoja_numero = h.numero
		WHERE h.evento_id = $1 AND h.numero BETWEEN $2 AND $3 ORDER BY h.numero, c.posicion`
)
