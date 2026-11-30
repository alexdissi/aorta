CREATE TABLE user_settings (
    user_id           uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    locale            text NOT NULL DEFAULT 'fr' CHECK (locale IN ('fr', 'en')),
    clock             text NOT NULL DEFAULT '24h' CHECK (clock IN ('24h', '12h')),
    distance_unit     text NOT NULL DEFAULT 'km' CHECK (distance_unit IN ('km', 'mi')),
    goal_sleep_min    integer NOT NULL DEFAULT 480 CHECK (goal_sleep_min BETWEEN 240 AND 720),
    goal_bedtime      time,
    goal_steps        integer NOT NULL DEFAULT 10000 CHECK (goal_steps BETWEEN 1000 AND 50000),
    goal_zone_minutes integer NOT NULL DEFAULT 22 CHECK (goal_zone_minutes BETWEEN 5 AND 180),
    updated_at        timestamptz NOT NULL DEFAULT now()
);
