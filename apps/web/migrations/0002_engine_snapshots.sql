CREATE TABLE apex.engine_snapshots (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  state jsonb NOT NULL,
  revision bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT engine_snapshots_singleton CHECK (id = 1)
);
