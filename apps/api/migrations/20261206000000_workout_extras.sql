-- +goose Up
-- +goose StatementBegin
ALTER TABLE workouts
    ADD COLUMN best_efforts jsonb,
    ADD COLUMN gear jsonb,
    ADD COLUMN avg_cadence real,
    ADD COLUMN relative_effort smallint,
    ADD COLUMN perceived_exertion smallint,
    ADD COLUMN description text;
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE workouts
    DROP COLUMN description,
    DROP COLUMN perceived_exertion,
    DROP COLUMN relative_effort,
    DROP COLUMN avg_cadence,
    DROP COLUMN gear,
    DROP COLUMN best_efforts;
-- +goose StatementEnd
