-- +goose Up
-- +goose StatementBegin
CREATE TABLE mcp_clients (
    id text PRIMARY KEY,
    name text NOT NULL,
    redirect_uris text[] NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mcp_auth_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id text NOT NULL REFERENCES mcp_clients (id) ON DELETE CASCADE,
    redirect_uri text NOT NULL,
    state text NOT NULL,
    code_challenge text NOT NULL,
    viewer_user_id uuid REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mcp_auth_requests_expires_idx ON mcp_auth_requests (expires_at);

CREATE TABLE mcp_grants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id text NOT NULL REFERENCES mcp_clients (id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    revoked_at timestamptz
);

CREATE INDEX mcp_grants_user_idx ON mcp_grants (user_id) WHERE revoked_at IS NULL;

CREATE TABLE mcp_tokens (
    token_hash bytea PRIMARY KEY,
    kind text NOT NULL CHECK (kind IN ('code', 'access', 'refresh')),
    grant_id uuid NOT NULL REFERENCES mcp_grants (id) ON DELETE CASCADE,
    redirect_uri text NOT NULL DEFAULT '',
    code_challenge text NOT NULL DEFAULT '',
    expires_at timestamptz NOT NULL,
    consumed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX mcp_tokens_grant_idx ON mcp_tokens (grant_id);
CREATE INDEX mcp_tokens_expires_idx ON mcp_tokens (expires_at);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE mcp_tokens;
DROP TABLE mcp_grants;
DROP TABLE mcp_auth_requests;
DROP TABLE mcp_clients;
-- +goose StatementEnd
