package usuarios

// Todo el SQL del módulo. Ninguna lectura para respuestas incluye clave_hash.
const (
	sqlColumnas = `SELECT id, nombre, apellido, correo, telefono, direccion, rol,
		(SELECT r.nombre FROM roles r WHERE r.id = usuarios.rol), activo, creado_en FROM usuarios `

	sqlFiltro = `WHERE ($1::text = 'todos' OR activo = ($1::text = 'activos'))
		AND ($2::int = 0 OR rol = $2::int)
		AND (nombre || ' ' || apellido ILIKE $3 ESCAPE '!' OR correo ILIKE $3 ESCAPE '!'
			OR telefono ILIKE $3 ESCAPE '!') `

	sqlContar = `SELECT count(*) FROM usuarios ` + sqlFiltro
	sqlListar = sqlColumnas + sqlFiltro + `ORDER BY
		CASE WHEN $4::text = 'nombre' AND NOT $5::bool THEN lower(nombre || ' ' || apellido) END,
		CASE WHEN $4::text = 'nombre' AND $5::bool THEN lower(nombre || ' ' || apellido) END DESC,
		CASE WHEN $4::text = 'correo' AND NOT $5::bool THEN correo END,
		CASE WHEN $4::text = 'correo' AND $5::bool THEN correo END DESC,
		CASE WHEN $4::text = 'rol' AND NOT $5::bool THEN (SELECT lower(r.nombre) FROM roles r WHERE r.id = usuarios.rol) END,
		CASE WHEN $4::text = 'rol' AND $5::bool THEN (SELECT lower(r.nombre) FROM roles r WHERE r.id = usuarios.rol) END DESC,
		CASE WHEN $4::text = 'creado_en' AND NOT $5::bool THEN creado_en END,
		CASE WHEN $4::text = 'creado_en' AND $5::bool THEN creado_en END DESC,
		id LIMIT $6 OFFSET $7`

	sqlLeer     = sqlColumnas + `WHERE id = $1`
	sqlBloquear = sqlColumnas + `WHERE id = $1 FOR UPDATE`
	// Siempre en el mismo orden: dos peticiones simultáneas se esperan en vez de dejar cero administradores.
	sqlBloquearAdministradores = `SELECT id FROM usuarios WHERE rol = $1 AND activo ORDER BY id FOR UPDATE`

	sqlInsertar = `INSERT INTO usuarios (nombre, apellido, correo, telefono, direccion, clave_hash, rol)
		VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`
	sqlActualizar = `UPDATE usuarios SET nombre = $2, apellido = $3, correo = $4, telefono = $5, direccion = $6,
		rol = $7, actualizado_en = now() WHERE id = $1`
	sqlActivar = `UPDATE usuarios SET activo = $2, actualizado_en = now() WHERE id = $1`

	sqlLeerClave  = `SELECT clave_hash FROM usuarios WHERE id = $1 AND activo`
	sqlPonerClave = `UPDATE usuarios SET clave_hash = $2, actualizado_en = now() WHERE id = $1`
	// Solo cambia si la clave comprobada sigue siendo la vigente: otra petición pudo cambiarla mientras tanto.
	sqlCambiarClave = `UPDATE usuarios SET clave_hash = $2, actualizado_en = now()
		WHERE id = $1 AND activo AND clave_hash = $3`

	sqlColumnasRol = `SELECT r.id, r.nombre, array_to_string(r.permisos, ' '),
		(SELECT count(*) FROM usuarios u WHERE u.rol = r.id) FROM roles r `
	sqlListarRoles   = sqlColumnasRol + `ORDER BY r.id <> 1, lower(r.nombre)`
	sqlLeerRol       = sqlColumnasRol + `WHERE r.id = $1`
	sqlBloquearRol   = sqlColumnasRol + `WHERE r.id = $1 FOR UPDATE`
	sqlInsertarRol   = `INSERT INTO roles (nombre, permisos) VALUES ($1, string_to_array($2, ' ')) RETURNING id`
	sqlActualizarRol = `UPDATE roles SET nombre = $2, permisos = string_to_array($3, ' '), actualizado_en = now() WHERE id = $1`
	sqlEliminarRol   = `DELETE FROM roles WHERE id = $1`
)
