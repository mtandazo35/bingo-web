-- Un bingo se puede dar por terminado aunque queden tablas sin jugar; se puede continuar después.
ALTER TABLE eventos ADD COLUMN terminado_en timestamptz;
