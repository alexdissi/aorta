-- +goose Up
ALTER TABLE users
    ADD COLUMN birth_date date,
    ADD COLUMN sex text,
    ADD COLUMN sleep_goal_minutes smallint NOT NULL DEFAULT 480,
    ADD COLUMN bedtime time,
    ADD COLUMN steps_goal integer NOT NULL DEFAULT 8000,
    ADD COLUMN zone_minutes_goal smallint NOT NULL DEFAULT 22,
    ADD COLUMN onboarded_at timestamptz,
    ADD CONSTRAINT users_birth_date_range CHECK (birth_date IS NULL OR birth_date >= DATE '1900-01-01'),
    ADD CONSTRAINT users_sex_check CHECK (sex IS NULL OR sex IN ('female', 'male')),
    ADD CONSTRAINT users_sleep_goal_range CHECK (sleep_goal_minutes BETWEEN 300 AND 660),
    ADD CONSTRAINT users_steps_goal_range CHECK (steps_goal BETWEEN 1000 AND 30000),
    ADD CONSTRAINT users_zone_minutes_goal_range CHECK (zone_minutes_goal BETWEEN 5 AND 120);

-- +goose Down
ALTER TABLE users
    DROP COLUMN onboarded_at,
    DROP COLUMN zone_minutes_goal,
    DROP COLUMN steps_goal,
    DROP COLUMN bedtime,
    DROP COLUMN sleep_goal_minutes,
    DROP COLUMN sex,
    DROP COLUMN birth_date;
