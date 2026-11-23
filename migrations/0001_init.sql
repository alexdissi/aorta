-- Aorta store: users, their Google grant (encrypted), browser sessions and
-- MCP tokens (keyed hashes only), plus the last snapshot per user.

CREATE TABLE users (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    google_subject text NOT NULL UNIQUE,
    prenom         text,
    nom            text,
    picture        text,
    email          text,
    birth_date     date,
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
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,
    demo         boolean NOT NULL DEFAULT false,
    user_agent   text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at   timestamptz NOT NULL
);
CREATE INDEX sessions_user_id_idx ON sessions (user_id);

CREATE TABLE mcp_tokens (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash   text NOT NULL UNIQUE,
    preview      text NOT NULL,
    label        text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    revoked_at   timestamptz
);
CREATE INDEX mcp_tokens_user_id_idx ON mcp_tokens (user_id);

CREATE TABLE health_snapshots (
    user_id    uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    days       integer NOT NULL,
    payload    jsonb NOT NULL,
    synced_at  timestamptz NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
