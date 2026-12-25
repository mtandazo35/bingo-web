-- Login crea usuarios; correo normalizado y único incluso si está inactivo.
-- Teléfono opcional y no único ('' significa ausente); las claves solo se guardan con bcrypt.
-- Las respuestas nunca exponen clave_hash y las cuentas se desactivan, no se borran.
CREATE TABLE usuarios (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre         varchar(100) NOT NULL,
    apellido       varchar(100) NOT NULL,
    correo         varchar(100) NOT NULL,
    telefono       varchar(10)  NOT NULL DEFAULT '',
    direccion      varchar(255) NOT NULL DEFAULT '',
    clave_hash     varchar(100) NOT NULL,
    rol            smallint     NOT NULL,
    activo         boolean      NOT NULL DEFAULT true,
    creado_en      timestamptz  NOT NULL DEFAULT now(),
    actualizado_en timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT usuarios_correo_en_minusculas CHECK (correo = lower(correo)),
    CONSTRAINT usuarios_rol_positivo CHECK (rol > 0)
);
CREATE UNIQUE INDEX usuarios_correo_uq ON usuarios (lower(correo));
CREATE INDEX usuarios_rol_activo_idx ON usuarios (rol, activo);
