-- +goose Up
-- +goose StatementBegin
CREATE TABLE health_connections (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider text NOT NULL,
    status text NOT NULL DEFAULT 'active',
    external_account_id text,
    scopes text[] NOT NULL DEFAULT '{}',
    connected_at timestamptz NOT NULL DEFAULT now(),
    revoked_at timestamptz,
    last_synced_at timestamptz,
    last_error text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT health_connections_status_check CHECK (status IN ('active', 'error', 'revoked')),
    CONSTRAINT health_connections_revoked_check CHECK ((status = 'revoked') = (revoked_at IS NOT NULL))
);

CREATE UNIQUE INDEX health_connections_live_key ON health_connections (user_id, provider) WHERE status <> 'revoked';

CREATE TRIGGER health_connections_set_updated_at BEFORE UPDATE ON health_connections FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE health_connection_secrets (
    connection_id uuid PRIMARY KEY REFERENCES health_connections (id) ON DELETE CASCADE,
    access_token text NOT NULL,
    refresh_token text,
    expires_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER health_connection_secrets_set_updated_at BEFORE UPDATE ON health_connection_secrets FOR EACH ROW EXECUTE FUNCTION set_updated_at();
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE health_connection_secrets;
DROP TABLE health_connections;
-- +goose StatementEnd
