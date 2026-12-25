-- Un evento es la configuración de un bingo: textos, premios, figura de cada tabla y numeración.
-- Las hojas y sus cartones quedan guardados: una reimpresión siempre sale idéntica.
CREATE TABLE eventos (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    titulo          varchar(80)  NOT NULL,
    subtitulo       varchar(120) NOT NULL DEFAULT '',
    organizador     varchar(160) NOT NULL DEFAULT '',
    lugar           varchar(160) NOT NULL DEFAULT '',
    fecha           date,
    hora            varchar(5)   NOT NULL DEFAULT '',
    valor           varchar(30)  NOT NULL DEFAULT '',
    nota            varchar(160) NOT NULL DEFAULT '',
    centro          varchar(16)  NOT NULL DEFAULT '',
    premios         text[]       NOT NULL DEFAULT '{}',
    color           varchar(7)   NOT NULL,
    tablas_por_hoja smallint     NOT NULL CHECK (tablas_por_hoja IN (1, 2, 4, 6)),
    -- Una máscara de 25 caracteres 0/1 (por filas) por cada tabla de la hoja.
    figuras         text[]       NOT NULL,
    numero_inicial  integer      NOT NULL DEFAULT 1 CHECK (numero_inicial > 0),
    logo            bytea,
    archivado       boolean      NOT NULL DEFAULT false,
    creado_en       timestamptz  NOT NULL DEFAULT now(),
    actualizado_en  timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT eventos_figuras_una_por_tabla CHECK (cardinality(figuras) = tablas_por_hoja)
);
CREATE INDEX eventos_archivado_idx ON eventos (archivado, id DESC);

CREATE TABLE hojas (
    evento_id bigint      NOT NULL REFERENCES eventos (id) ON DELETE CASCADE,
    numero    integer     NOT NULL CHECK (numero > 0),
    -- Código al azar impreso en la hoja: distingue una hoja auténtica de una inventada.
    codigo    varchar(8)  NOT NULL,
    creada_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (evento_id, numero),
    CONSTRAINT hojas_codigo_uq UNIQUE (evento_id, codigo)
);

CREATE TABLE cartones (
    evento_id   bigint   NOT NULL,
    hoja_numero integer  NOT NULL,
    posicion    smallint NOT NULL CHECK (posicion BETWEEN 1 AND 6),
    -- 25 bytes por filas; 0 = casilla sin número.
    numeros     bytea    NOT NULL CHECK (octet_length(numeros) = 25),
    -- Los mismos números ordenados dentro de cada columna: dos cartones con igual huella ganarían a la vez.
    huella      bytea    NOT NULL CHECK (octet_length(huella) = 25),
    PRIMARY KEY (evento_id, hoja_numero, posicion),
    FOREIGN KEY (evento_id, hoja_numero) REFERENCES hojas (evento_id, numero) ON DELETE CASCADE,
    CONSTRAINT cartones_huella_uq UNIQUE (evento_id, huella)
);
