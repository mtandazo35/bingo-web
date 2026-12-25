-- La pantalla general de auditoría lista todos los eventos del más reciente al más antiguo.
CREATE INDEX auditoria_fecha_idx ON auditoria (creado_en DESC, id DESC);
