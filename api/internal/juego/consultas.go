package juego

// Todo el SQL del módulo.
const (
	sqlEvento = `SELECT e.id, e.titulo, e.subtitulo, e.color, e.tablas_por_hoja, to_jsonb(e.figuras), e.archivado, e.terminado_en IS NOT NULL,
		coalesce((e.encabezado->>'sin_rotulo')::boolean, false),
		h.total, h.primera, h.ultima FROM eventos e
		CROSS JOIN LATERAL (SELECT count(*) AS total, coalesce(min(numero), 0) AS primera, coalesce(max(numero), 0) AS ultima
			FROM hojas WHERE evento_id = e.id) h WHERE e.id = $1`
	sqlBloquear = `SELECT id FROM eventos WHERE id = $1 FOR UPDATE`

	sqlPartidas = `SELECT p.id, p.numero, p.modalidad, p.sigue, to_jsonb(p.tablas), p.hoja_desde, p.hoja_hasta, to_jsonb(p.bolas), p.abierta, p.creada_en, p.cerrada_en,
		coalesce((SELECT jsonb_agg(jsonb_build_object('hoja', g.hoja_numero, 'tabla', g.tabla, 'bola', g.bola)
			ORDER BY g.registrado_en, g.hoja_numero, g.tabla) FROM ganadores g WHERE g.partida_id = p.id), '[]')
		FROM partidas p WHERE p.evento_id = $1 ORDER BY p.numero DESC LIMIT $2`
	sqlAbrir = `INSERT INTO partidas (evento_id, numero, tablas, hoja_desde, hoja_hasta, modalidad, sigue)
		SELECT $1, coalesce(max(numero), 0) + 1, $2::smallint[], $3, $4, $5, $6 FROM partidas WHERE evento_id = $1`
	sqlPonerBola  = `UPDATE partidas SET bolas = array_append(bolas, $2::smallint) WHERE id = $1`
	sqlQuitarBola = `UPDATE partidas SET bolas = trim_array(bolas, 1) WHERE id = $1`
	sqlCerrar     = `UPDATE partidas SET abierta = false, cerrada_en = now() WHERE id = $1`
	sqlTerminar   = `UPDATE eventos SET terminado_en = CASE WHEN $2 THEN now() END WHERE id = $1`
	sqlReabrir    = `UPDATE partidas SET abierta = true, cerrada_en = NULL WHERE id = $1`
	sqlPonerGana  = `INSERT INTO ganadores (partida_id, hoja_numero, tabla, bola) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`
	sqlQuitarGana = `DELETE FROM ganadores WHERE partida_id = $1 AND hoja_numero = $2 AND tabla = $3`
	sqlCartones   = `SELECT hoja_numero, posicion, numeros FROM cartones WHERE evento_id = $1 AND posicion = ANY ($2::smallint[])
		AND hoja_numero BETWEEN $3 AND $4`
	// $2 es el código impreso o, si va vacío, se busca por el número de hoja ($3).
	sqlHoja = `SELECT h.numero, h.codigo, c.posicion, c.numeros FROM hojas h
		JOIN cartones c ON c.evento_id = h.evento_id AND c.hoja_numero = h.numero
		WHERE h.evento_id = $1 AND (h.codigo = $2 OR ($2 = '' AND h.numero = $3)) ORDER BY c.posicion`
)
