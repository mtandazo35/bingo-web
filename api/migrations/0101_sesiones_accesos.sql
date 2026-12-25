-- La sesión guarda solo SHA-256 del token; el token vive en la cookie y el rol se consulta en usuarios.
-- Accesos no referencia usuarios para conservar intentos de correos inexistentes.
-- ip_clave agrupa IPv6 por /64; pendiente reserva el intento antes de comprobar la clave.
-- Las horas las escribe Go y se guardan como timestamptz UTC.
CREATE TABLE sesiones (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id  bigint       NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
    token_hash  char(64)     NOT NULL UNIQUE,
    creada_en   timestamptz  NOT NULL,
    ultimo_uso  timestamptz  NOT NULL,
    expira_en   timestamptz  NOT NULL,
    revocada_en timestamptz,
    ip          varchar(45)  NOT NULL DEFAULT '',
    user_agent  varchar(255) NOT NULL DEFAULT ''
);
CREATE INDEX sesiones_usuario_activas_idx ON sesiones (usuario_id) WHERE revocada_en IS NULL;
CREATE INDEX sesiones_expira_idx ON sesiones (expira_en);

CREATE TABLE accesos (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id bigint,
    correo     varchar(100) NOT NULL DEFAULT '',
    ip         varchar(45)  NOT NULL DEFAULT '',
    ip_clave   varchar(45)  NOT NULL DEFAULT '',
    user_agent varchar(255) NOT NULL DEFAULT '',
    resultado  varchar(20)  NOT NULL,
    creado_en  timestamptz  NOT NULL,
    CONSTRAINT accesos_resultado_valido CHECK (resultado IN
        ('pendiente', 'ok', 'clave_incorrecta', 'usuario_inexistente', 'inactivo', 'bloqueado', 'rol_invalido'))
);
CREATE INDEX accesos_ipclave_idx ON accesos (ip_clave, resultado, creado_en);
CREATE INDEX accesos_par_idx ON accesos (correo, ip_clave, resultado, creado_en);
CREATE INDEX accesos_correo_idx ON accesos (correo, resultado, creado_en);
CREATE INDEX accesos_creado_idx ON accesos (creado_en);
