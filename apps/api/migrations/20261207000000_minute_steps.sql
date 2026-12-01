-- +goose Up
-- +goose StatementBegin
ALTER TABLE heart_rate_days
    ADD COLUMN steps smallint[],
    ADD CONSTRAINT heart_rate_days_steps_minutes CHECK (steps IS NULL OR cardinality(steps) = 1440);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE heart_rate_days DROP CONSTRAINT heart_rate_days_steps_minutes, DROP COLUMN steps;
-- +goose StatementEnd
