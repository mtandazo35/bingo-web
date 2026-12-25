-- Actualizaciones del sistema: quién la pidió, de qué versión a cuál y cómo terminó. Sin fin, está en curso.
CREATE TABLE actualizaciones (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo        varchar(40)  NOT NULL UNIQUE,
    version_desde varchar(40)  NOT NULL,
    version_hasta varchar(40)  NOT NULL,
    pedido_por    bigint,
    origen        varchar(10)  NOT NULL CHECK (origen IN ('panel', 'comando')),
    inicio        timestamptz  NOT NULL DEFAULT now(),
    fin           timestamptz,
    resultado     varchar(10)  CHECK (resultado IN ('correcta', 'abortada', 'revertida', 'fallida')),
    paso_fallido  varchar(20)  NOT NULL DEFAULT '',
    mensaje       varchar(500) NOT NULL DEFAULT '',
    respaldo      varchar(120) NOT NULL DEFAULT '',
    CHECK ((fin IS NULL) = (resultado IS NULL))
);
-- Una a la vez.
CREATE UNIQUE INDEX actualizaciones_en_curso_idx ON actualizaciones ((true)) WHERE fin IS NULL;
