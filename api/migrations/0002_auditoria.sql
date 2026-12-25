-- La auditoría no referencia usuarios: conserva el historial aunque una cuenta desaparezca.
-- El detalle se limita y rechaza claves sensibles para evitar guardar secretos.
-- Las horas se guardan como timestamptz y las escribe el servidor en UTC.
CREATE TABLE auditoria (
    id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id      bigint,
    accion        varchar(60)  NOT NULL,
    objetivo_tipo varchar(30)  NOT NULL,
    objetivo_id   bigint,
    detalle       jsonb,
    ip            varchar(45)  NOT NULL DEFAULT '',
    creado_en     timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX auditoria_objetivo_idx ON auditoria
    (objetivo_tipo, objetivo_id, creado_en DESC, id DESC);
CREATE INDEX auditoria_actor_idx ON auditoria (actor_id, creado_en DESC);
