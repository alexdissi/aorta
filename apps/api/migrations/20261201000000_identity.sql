-- +goose Up
-- +goose StatementBegin
CREATE FUNCTION set_updated_at() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    email text NOT NULL,
    email_verified_at timestamptz,
    display_name text NOT NULL DEFAULT '',
    avatar_url text,
    locale text NOT NULL DEFAULT 'fr',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT users_email_key UNIQUE (email),
    CONSTRAINT users_email_lower CHECK (email = lower(email)),
    CONSTRAINT users_email_format CHECK (email ~ '^[^@\s]+@[^@\s]+$' AND length(email) <= 254),
    CONSTRAINT users_display_name_length CHECK (length(display_name) <= 100),
    CONSTRAINT users_avatar_url_https CHECK (avatar_url IS NULL OR avatar_url ~ '^https://'),
    CONSTRAINT users_locale_check CHECK (locale IN ('fr', 'en'))
);

CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE password_credentials (
    user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER password_credentials_set_updated_at BEFORE UPDATE ON password_credentials FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE user_identities (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    provider text NOT NULL,
    subject text NOT NULL,
    email text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_identities_provider_subject_key UNIQUE (provider, subject),
    CONSTRAINT user_identities_user_provider_key UNIQUE (user_id, provider),
    CONSTRAINT user_identities_provider_check CHECK (provider IN ('google'))
);

CREATE TABLE passkeys (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    credential_id bytea NOT NULL,
    public_key bytea NOT NULL,
    attestation_type text NOT NULL DEFAULT '',
    aaguid bytea,
    sign_count bigint NOT NULL DEFAULT 0,
    backup_eligible boolean NOT NULL DEFAULT false,
    backup_state boolean NOT NULL DEFAULT false,
    transports text[] NOT NULL DEFAULT '{}',
    name text NOT NULL DEFAULT 'Passkey',
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz,
    CONSTRAINT passkeys_credential_id_key UNIQUE (credential_id),
    CONSTRAINT passkeys_name_length CHECK (length(name) BETWEEN 1 AND 64),
    CONSTRAINT passkeys_sign_count_check CHECK (sign_count >= 0)
);

CREATE INDEX passkeys_user_id_idx ON passkeys (user_id);

CREATE TABLE sessions (
    id uuid PRIMARY KEY DEFAULT uuidv7(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash bytea NOT NULL,
    method text NOT NULL,
    client text NOT NULL,
    ip_address inet,
    user_agent text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL,
    CONSTRAINT sessions_token_hash_key UNIQUE (token_hash),
    CONSTRAINT sessions_method_check CHECK (method IN ('password', 'passkey', 'google')),
    CONSTRAINT sessions_client_check CHECK (client IN ('web', 'native')),
    CONSTRAINT sessions_expiry_check CHECK (expires_at > created_at)
);

CREATE INDEX sessions_user_id_idx ON sessions (user_id, created_at DESC);

CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE UNLOGGED TABLE pending_flows (
    key text PRIMARY KEY,
    payload jsonb NOT NULL,
    expires_at timestamptz NOT NULL
);

CREATE INDEX pending_flows_expires_at_idx ON pending_flows (expires_at);

CREATE UNLOGGED TABLE auth_counters (
    key text PRIMARY KEY,
    count integer NOT NULL DEFAULT 0,
    failures integer NOT NULL DEFAULT 0,
    locked_until timestamptz,
    last_at timestamptz,
    expires_at timestamptz NOT NULL
);

CREATE INDEX auth_counters_expires_at_idx ON auth_counters (expires_at);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP TABLE auth_counters;
DROP TABLE pending_flows;
DROP TABLE sessions;
DROP TABLE passkeys;
DROP TABLE user_identities;
DROP TABLE password_credentials;
DROP TABLE users;
DROP FUNCTION set_updated_at();
-- +goose StatementEnd
