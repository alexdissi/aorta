-- +goose Up
-- +goose StatementBegin
ALTER TABLE users
    ADD COLUMN timezone text NOT NULL DEFAULT 'Europe/Paris',
    ADD CONSTRAINT users_timezone_length CHECK (length(timezone) BETWEEN 1 AND 64);

DELETE FROM health_connections WHERE status = 'revoked';
UPDATE health_connections SET status = 'active' WHERE status = 'error';

ALTER TABLE health_connections
    DROP CONSTRAINT health_connections_revoked_check,
    DROP CONSTRAINT health_connections_status_check,
    DROP COLUMN revoked_at,
    ADD COLUMN sync_started_at timestamptz,
    ADD COLUMN last_attempt_at timestamptz,
    ADD COLUMN backfilled_at timestamptz,
    ADD CONSTRAINT health_connections_status_check CHECK (status IN ('active', 'reauth_required'));

DROP INDEX health_connections_live_key;
CREATE UNIQUE INDEX health_connections_user_provider_key ON health_connections (user_id, provider);
CREATE INDEX health_connections_due_idx ON health_connections (last_attempt_at NULLS FIRST) WHERE status = 'active';

CREATE TABLE health_days (
    connection_id uuid NOT NULL REFERENCES health_connections (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day date NOT NULL,
    steps integer,
    distance_m real,
    zone_minutes smallint,
    moderate_zone_minutes smallint,
    vigorous_zone_minutes smallint,
    active_kcal real,
    total_kcal real,
    resting_hr real,
    min_hr real,
    avg_hr real,
    max_hr real,
    hrv_ms real,
    respiratory_rate real,
    spo2_percent real,
    skin_temp_c real,
    skin_temp_baseline_c real,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, day),
    CONSTRAINT health_days_steps_range CHECK (steps IS NULL OR steps BETWEEN 0 AND 200000),
    CONSTRAINT health_days_hr_range CHECK (
        (resting_hr IS NULL OR resting_hr BETWEEN 20 AND 250)
        AND (min_hr IS NULL OR min_hr BETWEEN 20 AND 250)
        AND (avg_hr IS NULL OR avg_hr BETWEEN 20 AND 250)
        AND (max_hr IS NULL OR max_hr BETWEEN 20 AND 250)
    ),
    CONSTRAINT health_days_hrv_range CHECK (hrv_ms IS NULL OR hrv_ms BETWEEN 0 AND 500),
    CONSTRAINT health_days_spo2_range CHECK (spo2_percent IS NULL OR spo2_percent BETWEEN 50 AND 100)
);

CREATE INDEX health_days_user_day_idx ON health_days (user_id, day DESC);

CREATE TABLE sleep_sessions (
    connection_id uuid NOT NULL REFERENCES health_connections (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    external_id text NOT NULL,
    wake_day date NOT NULL,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    minutes_asleep smallint NOT NULL,
    minutes_awake smallint NOT NULL,
    minutes_light smallint NOT NULL,
    minutes_deep smallint NOT NULL,
    minutes_rem smallint NOT NULL,
    stages jsonb NOT NULL DEFAULT '[]',
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, external_id),
    CONSTRAINT sleep_sessions_order CHECK (end_at > start_at),
    CONSTRAINT sleep_sessions_minutes CHECK (
        minutes_asleep BETWEEN 0 AND 1440 AND minutes_awake BETWEEN 0 AND 1440
        AND minutes_light >= 0 AND minutes_deep >= 0 AND minutes_rem >= 0
    )
);

CREATE INDEX sleep_sessions_user_day_idx ON sleep_sessions (user_id, wake_day DESC);

CREATE TABLE workouts (
    connection_id uuid NOT NULL REFERENCES health_connections (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    external_id text NOT NULL,
    day date NOT NULL,
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL,
    activity_type text,
    display_name text,
    active_seconds integer,
    distance_m real,
    kcal real,
    steps integer,
    avg_hr real,
    max_hr real,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, external_id),
    CONSTRAINT workouts_order CHECK (end_at >= start_at)
);

CREATE INDEX workouts_user_day_idx ON workouts (user_id, day DESC);

CREATE TABLE heart_rate_days (
    connection_id uuid NOT NULL REFERENCES health_connections (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day date NOT NULL,
    bpm smallint[] NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (connection_id, day),
    CONSTRAINT heart_rate_days_minutes CHECK (cardinality(bpm) = 1440)
);

CREATE INDEX heart_rate_days_user_day_idx ON heart_rate_days (user_id, day DESC);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE heart_rate_days;
DROP TABLE workouts;
DROP TABLE sleep_sessions;
DROP TABLE health_days;
DROP INDEX health_connections_due_idx;
DROP INDEX health_connections_user_provider_key;
ALTER TABLE health_connections
    DROP CONSTRAINT health_connections_status_check,
    DROP COLUMN backfilled_at,
    DROP COLUMN last_attempt_at,
    DROP COLUMN sync_started_at,
    ADD COLUMN revoked_at timestamptz,
    ADD CONSTRAINT health_connections_status_check CHECK (status IN ('active', 'error', 'revoked'));
CREATE UNIQUE INDEX health_connections_live_key ON health_connections (user_id, provider) WHERE status <> 'revoked';
ALTER TABLE users DROP CONSTRAINT users_timezone_length, DROP COLUMN timezone;
-- +goose StatementEnd
