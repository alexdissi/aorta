# Aorta API: working contract

Go API (Echo v5, pgx, goose) behind the Aorta web app and future native apps. Read this before adding a feature; when the code and this file disagree, fix one of them.

## Commands

```bash
docker compose up -d                          # PostgreSQL 19 on :5434, API on :8091 (migrates on start)
cp .env.example .env                          # then set SECRET_KEY
set -a; source .env; set +a; go test ./...    # tests run on the DATABASE_URL server, skipped without it
golangci-lint fmt && golangci-lint run ./...  # gofumpt, depguard (import graph), forbidigo, gosec
```

## Layout

```
cmd/api                     the binary: config, database, migrations, server on :8080, graceful shutdown
internal/app                config.go (six env vars, the rest derives from APP_URL), app.go (composition root), cleanup
internal/server             routes, request id, access log, same-origin check, rate limits, error handler
internal/auth               accounts and sign-in: password, passkeys, OAuth providers, sessions, Authenticator
internal/connections        health data providers linked to an account: OAuth connect, sealed tokens, revoke
internal/users              the signed-in user: profile, locale, account deletion
internal/platform/database  pgx pool, Q(ctx), InTx, RequireTx, timeouts, embedded goose migrations
internal/platform/flow      short-lived pending steps (codes, OAuth state, WebAuthn ceremonies), one table
internal/platform/httpx     AppError, Bind + Validate, Identity in the request, cookie jar
internal/platform/secure    random tokens and their SHA-256, Argon2id, AES-GCM sealer (HKDF per purpose)
internal/platform/mail      Sender interface, Resend client, log sender for development
migrations                  goose SQL files, embedded in the binary
```

## Import graph (enforced by depguard)

```
platform     imports no feature
auth         imports platform only
connections  imports platform only (never auth: health data is independent from sign-in)
users        talks to auth and connections through small interfaces in its service.go
app, server  import everything; nothing imports them
```

`users` owns the account lifecycle that spans features: deletion disconnects every health provider (network, outside any transaction), then forgets the email-keyed auth state and deletes the row in one transaction; every table cascades on `users`.

## Feature pattern

One flat package per feature: `models.go` (no json tags), `errors.go` (`httpx.AppError` sentinels a client may see, plain errors otherwise), `dto.go` (inputs with `Validate(*httpx.Fields)`, outputs with json tags), `store.go` and `<topic>_store.go` (one `Store`, hand-written SQL), `service.go` (rules, transactions, `Deps` struct), `handler.go` (`Bind` registers routes; a handler reads identity, binds, calls one service method, writes JSON).

- Stores take `*database.DB` and a clock, query through `r.db.Q(ctx)` so a transaction in `ctx` is joined, and give every query `ReadTimeout` or `WriteTimeout`. `pgx.ErrNoRows` becomes a sentinel inside the store.
- Services depend on concrete stores of their own package and on small interfaces for anything outside it. No interface exists only to be mocked: tests run against a real PostgreSQL.
- Inside `InTx`, use the `ctx` the callback receives. No network call inside a transaction.
- Errors are returned with context (`fmt.Errorf("verb thing: %w", err)`) or logged, never both. Only best-effort side effects are logged and swallowed.
- Only `internal/app` builds Stores (forbidigo). Only `cmd/api` reads the environment.

## Authentication

- Accounts never depend on a provider: `users` holds the person, `password_credentials`, `passkeys` and `user_identities (provider, subject)` hold the ways to sign in. An account keeps at least one of them (`removeMethod` locks the user row and counts).
- Password and passkey sign-ups send a 6-digit code first (`pending_flows`, 3 attempts, 10 min), so every account has a verified email. Asking for an existing email answers the same way and mails the owner instead.
- Passkeys: resident keys and user verification required; sign-in is usernameless (discoverable), the user handle is the account id. Adding or deleting a passkey, linking or unlinking a provider and deleting the account need a sign-in younger than 10 minutes.
- OAuth providers implement `auth.OAuthProvider` (Google today, PKCE, `openid email profile` only). A new provider is a new type, a line in `app.go` and a migration widening the `provider` and `method` checks. Sign-in with a provider links an existing account only when both the provider and the account have verified the email.
- Sessions: opaque random token, stored as SHA-256, 30 days sliding (touched at most every 12 h), 180 days at most, 10 per user. Web clients get an HttpOnly `__Host-session` cookie (SameSite Lax); `"client": "native"` returns the token for `Authorization: Bearer`.
- CSRF: unsafe requests without a bearer token need the app's Origin and a JSON body. Login and code sends are rate limited per IP and budgeted per email in `auth_counters`.

## Health connections

`connections.Provider` (`ID`, `Name`, `AuthURL`, `Exchange`, `Revoke`) is the only thing a new source implements. A connection is one live row per (user, provider), reconnecting reuses it; tokens live in `health_connection_secrets`, sealed with AES-GCM under a key derived from `SECRET_KEY`. Health scopes are only ever requested here, never at sign-in. Sources without a server API (Apple Health) will push from a native client authenticated with a bearer session into a provider of their own; the connection row and lifecycle stay the same.

## Migrations

One file per change, newer than every other, with a Down that undoes it. Never edit an applied file. Constraints and indexes are part of the change: no index without the query that needs it.

## Configuration

`DATABASE_URL`, `APP_URL` and `SECRET_KEY` are required; `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` enable Google sign-in and Google Health; `RESEND_API_KEY` sends real email (required once `APP_URL` is https). Everything else derives from `APP_URL`: production mode and secure cookies (https), the passkey relying party and origin, the sender address. The client IP comes from `X-Forwarded-For` only when the hop is loopback or private.

## Tests

Test the paths that matter, end to end, not every function: `internal/server` drives the real router against a fresh database per run (sign-up, reset, Google, sessions and CSRF, passkey gate, health connection, account erasure), `platform/secure` checks the cryptography. Add a test with a feature only when it protects a rule a regression would break silently.
