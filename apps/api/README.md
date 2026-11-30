# Aorta API

The Go API behind Aorta: accounts (email and password, passkeys, Google), sessions, and the health data providers a user links to their account. PostgreSQL 19, Echo v5, Go 1.27.

See [AGENTS.md](AGENTS.md) for the architecture and the rules the code follows.

```bash
cp .env.example .env   # set SECRET_KEY
docker compose up -d   # API on localhost:8091
```

| Method | Route | Purpose |
|---|---|---|
| `POST` | `/api/auth/password/register`, `/register/verify` | Sign up with a code sent by email |
| `POST` | `/api/auth/password/login`, `/forgot`, `/reset` | Sign in, reset by code |
| `PUT` | `/api/auth/password` | Change or set the password |
| `POST` | `/api/auth/passkey/register`, `/register/verify`, `/register/finish` | Sign up with a passkey |
| `POST` | `/api/auth/passkey/login`, `/login/finish` | Usernameless passkey sign-in |
| `GET` `POST` `PATCH` `DELETE` | `/api/auth/passkeys…` | Manage passkeys |
| `GET` | `/api/auth/oauth/:provider/start`, `/callback` | Sign in or link (`?intent=link`) with a provider |
| `DELETE` | `/api/auth/oauth/:provider` | Unlink a provider |
| `GET` | `/api/auth/methods`, `/api/auth/providers` | Sign-in methods of the account, available providers |
| `GET` `DELETE` | `/api/auth/sessions…`, `POST /api/auth/logout` | Sessions |
| `GET` `PATCH` `DELETE` | `/api/me` | Profile, locale, account deletion |
| `GET` | `/api/connections/providers`, `/api/connections` | Health providers and live connections |
| `GET` | `/api/connections/:provider/start`, `/callback` | Connect a health provider |
| `DELETE` | `/api/connections/:id` | Disconnect and revoke at the provider |
| `GET` | `/healthz` | Liveness and database check |

Ceremony finish endpoints take the WebAuthn JSON as the body and `?flow_id=` (plus `client=native`, `name=`) in the query.
