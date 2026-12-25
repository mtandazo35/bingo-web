-- Accesos guarda también el fin de cada sesión: cierre voluntario (salida) o hecho por el sistema, con su motivo.
-- Estas filas no son intentos de entrada y no cuentan para los límites del login.
ALTER TABLE accesos ADD COLUMN motivo varchar(30) NOT NULL DEFAULT '';
ALTER TABLE accesos DROP CONSTRAINT accesos_resultado_valido;
ALTER TABLE accesos ADD CONSTRAINT accesos_resultado_valido CHECK (resultado IN
    ('pendiente', 'ok', 'clave_incorrecta', 'usuario_inexistente', 'inactivo', 'bloqueado', 'rol_invalido',
     'salida', 'sesion_revocada'));
