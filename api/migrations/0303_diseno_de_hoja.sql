-- Encabezado a medida, varias imágenes por hoja y, si se quiere, los mismos números en todas las tablas de la hoja.
ALTER TABLE eventos
    ADD COLUMN numeros_iguales boolean NOT NULL DEFAULT false,
    ADD COLUMN encabezado jsonb NOT NULL DEFAULT '{"textos": true, "alineacion": "centro", "fondo": "", "etiqueta": "Organiza:",
        "titulo_tamano": "normal", "titulo_color": "", "subtitulo_tamano": "normal", "subtitulo_color": "",
        "organizador_tamano": "normal", "organizador_color": ""}';

CREATE TABLE evento_imagenes (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    evento_id bigint      NOT NULL REFERENCES eventos (id) ON DELETE CASCADE,
    orden     smallint    NOT NULL,
    lugar     varchar(10) NOT NULL CHECK (lugar IN ('izquierda', 'centro', 'derecha', 'completo', 'tabla')),
    -- Solo con lugar = 'tabla': 0 = en todas.
    tabla     smallint    NOT NULL DEFAULT 0 CHECK (tabla BETWEEN 0 AND 6),
    tamano    varchar(10) NOT NULL DEFAULT 'normal' CHECK (tamano IN ('chico', 'normal', 'grande')),
    tipo      varchar(20) NOT NULL CHECK (tipo IN ('image/jpeg', 'image/png')),
    datos     bytea       NOT NULL
);
CREATE INDEX evento_imagenes_evento_idx ON evento_imagenes (evento_id, orden);
INSERT INTO evento_imagenes (evento_id, orden, lugar, tipo, datos)
    SELECT id, 0, 'izquierda', 'image/jpeg', logo FROM eventos WHERE logo IS NOT NULL;
ALTER TABLE eventos DROP COLUMN logo;

-- repetida marca la copia de una tabla dentro de su MISMA hoja; entre hojas no se repite ninguna.
ALTER TABLE cartones DROP CONSTRAINT cartones_huella_uq, ADD COLUMN repetida boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX cartones_huella_uq ON cartones (evento_id, huella) WHERE NOT repetida;
