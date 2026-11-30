-- +goose Up
-- +goose StatementBegin
ALTER TABLE workouts
    ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid(),
    ADD COLUMN has_gps boolean NOT NULL DEFAULT false,
    ADD COLUMN elevation_gain_m real,
    ADD COLUMN splits jsonb NOT NULL DEFAULT '[]',
    ADD COLUMN zones jsonb,
    ADD COLUMN route_status text,
    ADD CONSTRAINT workouts_route_status_check CHECK (route_status IN ('ready', 'unavailable'));

CREATE UNIQUE INDEX workouts_id_key ON workouts (id);
CREATE INDEX workouts_route_pending_idx ON workouts (connection_id, start_at DESC) WHERE has_gps AND route_status IS NULL;

CREATE TABLE workout_routes (
    connection_id uuid NOT NULL,
    external_id text NOT NULL,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    polyline text NOT NULL,
    samples jsonb NOT NULL,
    fetched_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, external_id),
    FOREIGN KEY (connection_id, external_id) REFERENCES workouts (connection_id, external_id) ON DELETE CASCADE
);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE workout_routes;
DROP INDEX workouts_route_pending_idx;
DROP INDEX workouts_id_key;
ALTER TABLE workouts
    DROP CONSTRAINT workouts_route_status_check,
    DROP COLUMN route_status,
    DROP COLUMN zones,
    DROP COLUMN splits,
    DROP COLUMN elevation_gain_m,
    DROP COLUMN has_gps,
    DROP COLUMN id;
-- +goose StatementEnd
