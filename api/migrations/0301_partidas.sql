-- El día del bingo: cada partida juega una tabla de la hoja (0 = todas a la vez) y guarda las bolas en el orden cantado.
-- Solo hay una partida abierta por evento.
CREATE TABLE partidas (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    evento_id  bigint      NOT NULL REFERENCES eventos (id) ON DELETE CASCADE,
    numero     integer     NOT NULL,
    tabla      smallint    NOT NULL CHECK (tabla BETWEEN 0 AND 6),
    bolas      smallint[]  NOT NULL DEFAULT '{}' CHECK (cardinality(bolas) <= 75),
    abierta    boolean     NOT NULL DEFAULT true,
    creada_en  timestamptz NOT NULL DEFAULT now(),
    cerrada_en timestamptz,
    CONSTRAINT partidas_numero_uq UNIQUE (evento_id, numero)
);
CREATE UNIQUE INDEX partidas_una_abierta_uq ON partidas (evento_id) WHERE abierta;

CREATE TABLE ganadores (
    partida_id    bigint      NOT NULL REFERENCES partidas (id) ON DELETE CASCADE,
    hoja_numero   integer     NOT NULL,
    tabla         smallint    NOT NULL CHECK (tabla BETWEEN 1 AND 6),
    -- Cuántas bolas iban cuando se completó el cartón.
    bola          smallint    NOT NULL,
    registrado_en timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (partida_id, hoja_numero, tabla)
);
