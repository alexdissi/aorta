CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT uuidv7(),
    google_subject text NOT NULL UNIQUE,
    prenom         text,
    nom            text,
    picture        text,
    email          text,
    birth_date     date,
    sex            text CHECK (sex IN ('male', 'female')),
    demo           boolean NOT NULL DEFAULT false,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE google_accounts (
    user_id       uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    access_token  text NOT NULL,
    refresh_token text,
    expires_at    timestamptz NOT NULL,
    scopes        text[] NOT NULL DEFAULT '{}'::text[],
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    id           uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,
    demo         boolean NOT NULL DEFAULT false,
    user_agent   text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE daily_metrics (
    user_id                 uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day                     date NOT NULL,
    day_start               timestamptz NOT NULL,
    steps                   double precision NOT NULL DEFAULT 0,
    distance_m              double precision NOT NULL DEFAULT 0,
    zone_minutes            double precision NOT NULL DEFAULT 0,
    moderate_zone_minutes   double precision,
    vigorous_zone_minutes   double precision,
    active_kcal             double precision NOT NULL DEFAULT 0,
    total_kcal              double precision NOT NULL DEFAULT 0,
    resting_hr              double precision,
    min_hr                  double precision,
    max_hr                  double precision,
    avg_hr                  double precision,
    spo2                    double precision,
    hrv_ms                  double precision,
    respiratory_rate        double precision,
    skin_temp_c             double precision,
    skin_temp_baseline_c    double precision,
    source_updated_at       timestamptz NOT NULL,
    stored_at               timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, day)
);

CREATE TABLE sleep_sessions (
    user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_id      text NOT NULL,
    wake_day       date NOT NULL,
    start_at       timestamptz NOT NULL,
    end_at         timestamptz NOT NULL,
    minutes_asleep double precision NOT NULL,
    minutes_awake  double precision NOT NULL,
    stages         jsonb NOT NULL DEFAULT '[]'::jsonb,
    stored_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, source_id)
);
CREATE INDEX sleep_sessions_user_day_idx ON sleep_sessions (user_id, wake_day DESC);

CREATE TABLE workouts (
    user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_id      text NOT NULL,
    start_at       timestamptz NOT NULL,
    end_at         timestamptz NOT NULL,
    activity_type  text,
    display_name   text,
    active_seconds double precision,
    distance_m     double precision,
    kcal           double precision,
    steps          double precision,
    avg_hr         double precision,
    max_hr         double precision,
    zones          jsonb,
    stored_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, source_id)
);
CREATE INDEX workouts_user_start_idx ON workouts (user_id, start_at DESC);

CREATE TABLE vo2_max (
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day     date NOT NULL,
    at      timestamptz NOT NULL,
    value   double precision NOT NULL,
    PRIMARY KEY (user_id, day)
);

CREATE TABLE body_measurements (
    user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    at               timestamptz NOT NULL,
    weight_kg        double precision,
    body_fat_percent double precision,
    PRIMARY KEY (user_id, at)
);

CREATE TABLE sync_state (
    user_id         uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    status          text NOT NULL DEFAULT 'idle' CHECK (status IN ('idle', 'running', 'failed')),
    backfilled      boolean NOT NULL DEFAULT false,
    last_success_at timestamptz,
    last_attempt_at timestamptz,
    last_error      text,
    partial_failures text[] NOT NULL DEFAULT '{}'::text[],
    today_samples   jsonb NOT NULL DEFAULT '[]'::jsonb,
    devices         jsonb NOT NULL DEFAULT '[]'::jsonb,
    revision        bigint NOT NULL DEFAULT 0
);
