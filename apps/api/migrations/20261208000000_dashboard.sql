-- +goose Up
ALTER TABLE users ADD COLUMN dashboard jsonb,
    ADD CONSTRAINT users_dashboard_array CHECK (dashboard IS NULL OR (jsonb_typeof(dashboard) = 'array' AND jsonb_array_length(dashboard) <= 24));

-- +goose Down
ALTER TABLE users DROP CONSTRAINT users_dashboard_array, DROP COLUMN dashboard;
