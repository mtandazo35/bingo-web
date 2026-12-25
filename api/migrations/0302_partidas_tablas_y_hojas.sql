-- Una partida juega las tablas que se elijan (antes, una o todas) y solo entran las hojas de un rango: las vendidas.
ALTER TABLE partidas
    ADD COLUMN tablas     smallint[] CHECK (cardinality(tablas) BETWEEN 1 AND 6 AND 1 <= ALL (tablas) AND 6 >= ALL (tablas)),
    ADD COLUMN hoja_desde integer,
    ADD COLUMN hoja_hasta integer;
UPDATE partidas p SET
    tablas = CASE WHEN p.tabla = 0 THEN (SELECT array_agg(n::smallint) FROM generate_series(1, e.tablas_por_hoja) n)
        ELSE ARRAY[p.tabla] END,
    hoja_desde = coalesce((SELECT min(numero) FROM hojas WHERE evento_id = e.id), 1),
    hoja_hasta = coalesce((SELECT max(numero) FROM hojas WHERE evento_id = e.id), 1)
    FROM eventos e WHERE e.id = p.evento_id;
ALTER TABLE partidas
    ALTER COLUMN tablas SET NOT NULL,
    ALTER COLUMN hoja_desde SET NOT NULL,
    ALTER COLUMN hoja_hasta SET NOT NULL,
    ADD CONSTRAINT partidas_rango_ck CHECK (hoja_desde BETWEEN 1 AND hoja_hasta),
    DROP COLUMN tabla;
