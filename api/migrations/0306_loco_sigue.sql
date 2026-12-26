-- En el bingo loco gana quien tenga los cinco primeros números que salgan; si nadie los tiene, la jugada sigue con esta
-- modalidad. Vacía en las demás y en las jugadas de bingo loco anteriores a esta regla.
ALTER TABLE partidas ADD COLUMN sigue varchar(10) NOT NULL DEFAULT ''
    CHECK (sigue = '' OR (modalidad = 'loco' AND sigue IN ('quina', 'llena')));
