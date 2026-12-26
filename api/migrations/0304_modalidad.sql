-- Cómo se gana cada jugada: toda la tabla, una línea de cinco, la cruz o los cinco primeros números que salgan.
ALTER TABLE partidas ADD COLUMN modalidad varchar(10) NOT NULL DEFAULT 'llena'
    CHECK (modalidad IN ('llena', 'quina', 'cruz', 'loco'));
