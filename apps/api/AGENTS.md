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
internal/connections        health data providers linked to an account: OAuth connect, sealed tokens, refresh, revoke, sync claims
internal/connections/googlehealth  Google Health: OAuth, API client (retries, pages, roll-ups), Pull into the common format
internal/health             the common format and its tables: days, nights, workouts, per-minute heart rate; read API
internal/syncer             scheduler and manual sync: claim, token, Pull, write, record the outcome
internal/scores             sleep, effort and recovery against the wearer's own 30-day baseline
internal/insights           the Sleep, Recovery and Activity pages: debt, regularity, suggested bedtime, vitals against a 60-day normal, training load
internal/mcp                AI apps (Claude, ChatGPT): OAuth 2.1 server with discovery, dynamic registration, PKCE and rotating tokens, consent, read-only MCP tools over health, scores and insights
internal/users              the signed-in user: profile, goals, locale, time zone, account deletion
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
connections  imports platform only (never auth: health data is independent from sign-in); googlehealth adds health
health       imports platform only: stored data never knows its source
syncer       imports connections and health, and reaches providers through Puller
scores       imports health, and users through a small interface
insights     imports health and scores, and users through a small interface
mcp          imports health, scores, insights and users to answer tools; never auth or connections
users        talks to auth and connections through small interfaces in its service.go
app, server  import everything; nothing imports them
```

`users` owns the account lifecycle that spans features: deletion disconnects every health provider (network, outside any transaction), then forgets the email-keyed auth state and deletes the row in one transaction; every table cascades on `users`.

## AI apps (MCP)

- Issuer is `APP_URL + /api`, the resource is `APP_URL + /api/mcp`. Discovery is served at the root `/.well-known/*` (with the `/api` suffix forms) and under `/api/.well-known/*`, so it works whether or not the proxy forwards the root.
- `/api/oauth/register`, `/api/oauth/token` and `/api/mcp` are mounted outside `sameOrigin`: AI servers call them server to server. `/api/mcp` is bearer only and rate limited per grant.
- A grant is one user and one client. Codes last 5 minutes, access tokens 1 hour, refresh tokens 60 days and rotate. A spent code or refresh token presented again revokes the whole grant.
- The consent page is the app route `/app/oauth/consent`. A request binds to the first signed-in user who views it.
- Tools are read-only and never return GPS coordinates, email or source tokens. Claude is added with the prefilled link `claude.ai/customize/connectors?modal=add-custom-connector&connectorName=Aorta&connectorUrl=…`.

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

A source implements `connections.Provider` (`ID`, `Name`, `AuthURL`, `Exchange`, `Refresh`, `Revoke`) and `syncer.Puller` (`Pull(ctx, token, health.Window) (health.Pull, error)`), and is added in `app.go`. A connection is one row per (user, provider), reconnecting reuses it; tokens live in `health_connection_secrets`, sealed with AES-GCM under a key derived from `SECRET_KEY`, refreshed two minutes before they expire. Health scopes are only ever requested here, never at sign-in. Sources without a server API (Apple Health) will push from a native client into a provider of their own; the connection row and lifecycle stay the same.

Sync: `syncer.Run` claims due connections every minute (`FOR UPDATE SKIP LOCKED`, every 20 min, a run older than 15 min counts as dead). The first run pulls 180 days, later runs 10 days, so late data and edits land. Writes are upserts keyed by (connection, day) or (connection, external id): a sync can be replayed without duplicates. A revoked grant sets `reauth_required` and stops scheduling until the user reconnects; any other failure is retried on the next slot. Connecting starts the first sync; `POST /api/connections/:id/sync` starts one by hand. Days are cut at midnight in the user's time zone (`users.timezone`, set by the app).

Google rules (Limited Use): read-only scopes, only the three Google Health ones the screens use; the data serves the user's own dashboard and AI, nothing else; no health value is ever logged; disconnecting deletes the connection and, by cascade, every row it brought; deleting the account deletes everything. The Google Health scopes are restricted: past 100 users the OAuth client needs Google's verification and a yearly CASA security assessment. The OAuth client must list `<APP_URL>/api/connections/google_health/callback` as a redirect URI.

## Migrations

One file per change, newer than every other, with a Down that undoes it. Never edit an applied file. Constraints and indexes are part of the change: no index without the query that needs it.

## Configuration

`DATABASE_URL`, `APP_URL` and `SECRET_KEY` are required; `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` enable Google sign-in and Google Health; `RESEND_API_KEY` sends real email (required once `APP_URL` is https). Everything else derives from `APP_URL`: production mode and secure cookies (https), the passkey relying party and origin, the sender address. The client IP comes from `X-Forwarded-For` only when the hop is loopback or private.

## Tests

Test the paths that matter, end to end, not every function: `internal/server` drives the real router against a fresh database per run (sign-up, reset, Google, sessions and CSRF, passkey gate, health connection, Google Health sync against a fake Google server, account erasure), `platform/secure` checks the cryptography. Add a test with a feature only when it protects a rule a regression would break silently.
