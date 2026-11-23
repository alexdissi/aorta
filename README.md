<div align="center">

<img src="static/icon.svg" alt="Aorta" width="96" height="96">

# Aorta

**Your Google Health data, readable by Claude.**
Sign in with Google once, hand Claude a private MCP link, ask it how you slept.

[![Rust](https://img.shields.io/badge/Rust-2021-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org)
[![Axum](https://img.shields.io/badge/Axum-0.8-6E4AFF?style=flat-square)](https://github.com/tokio-rs/axum)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-19-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white)](compose.yaml)
[![MCP](https://img.shields.io/badge/MCP-2025--11--25-FF4F6D?style=flat-square)](https://modelcontextprotocol.io)
[![Google Health API](https://img.shields.io/badge/Google%20Health%20API-v4-4285F4?style=flat-square&logo=google&logoColor=white)](https://developers.google.com/health)
[![License: MIT](https://img.shields.io/badge/License-MIT-3DDC97?style=flat-square)](#license)

[Features](#features) · [Quick start](#quick-start) · [Connect Claude](#connect-claude) · [Tools](#mcp-tools) · [API](#http-api) · [Security](#security) · [Deploy](#deployment)

</div>

---

## Overview

Aorta is a small, self-hosted bridge between the **Google Health API** (Fitbit, Pixel Watch and other Google wearables) and **Claude**, over the **Model Context Protocol**.

It is a Rust port of [Lumen](https://github.com/alexdissi/lumen)'s backend: the same Google Health client, the same data fold, the same scoring and the same five read-only MCP tools, plus a WHOOP-style biological age. The dashboard is gone; what remains is a one-page setup UI that does exactly two things: connect your Google account, and mint secure MCP links.

```
You ──▶ Aorta setup page ──▶ Google OAuth (PKCE) ──▶ encrypted grant in Postgres
Claude ──▶ /api/mcp?token=aor_… ──▶ Aorta ──▶ Google Health API ──▶ scored answer
```

## Features

| | |
|---|---|
| 🫀 **Lumen-exact scoring** | Recovery, sleep, effort, energy and stress, computed against your own trailing baseline. Verified output-for-output against the original TypeScript. |
| 🔌 **Remote MCP server** | Streamable HTTP (stateless JSON-RPC), protocol `2025-11-25` down to `2024-11-05`, with `serverInfo.icons`. Works with claude.ai, Claude Desktop and Claude Code. |
| 🔐 **Secure by default** | OAuth 2.0 + PKCE, AES-256-GCM tokens at rest, HMAC-hashed sessions and MCP links, one-secret kill switch. |
| 🔗 **Revocable links** | One link per device or app, shown once, revocable individually from the setup page. |
| ⚡ **Fast and small** | Single static binary, ~35 MB distroless image, concurrent Google fetches with backoff, stale-while-revalidate snapshot cache with single-flight syncs, gzip/brotli responses. |
| 🧬 **Aorta Age** | WHOOP-style biological age and Pace of Aging, with every contributor explained. |
| 🪶 **Featherweight UI** | One HTML page, no framework, no build step, ~13 KB. |
| 🌍 **Timezone-correct** | Days are cut at *your* midnight; every timestamp Claude sees is on your clock. |

## Tech stack

| Layer | Choice |
|---|---|
| Language | Rust (edition 2021) |
| HTTP | Axum 0.8 · Tokio |
| Database | PostgreSQL 19 · SQLx (embedded migrations) |
| Google | Health API v4 via `reqwest` + rustls |
| Crypto | `aes-gcm` · `hmac` + `sha2` · `hkdf` |
| Runtime | Docker Compose · distroless `cc-debian12:nonroot` |

## Quick start

**Prerequisites:** Docker with Compose v2, and a Google Cloud project (see [Google setup](#google-setup)).

```bash
git clone https://github.com/alexdissi/aorta.git && cd aorta
cp .env.example .env            # fill in the values below
docker compose up -d --build
open http://localhost:8080
```

Migrations run on boot. The app is healthy when `docker compose ps` shows `(healthy)`.

> [!TIP]
> No Google client yet? Set `AORTA_DEMO=1` to explore with a deterministic month of sample data, the same seed Lumen uses.

### Configuration

| Variable | Required | Default | Description |
|---|:---:|---|---|
| `APP_URL` | ✅ | `http://localhost:8080` | Public origin. Builds the OAuth redirect URI and icon URLs. |
| `GOOGLE_CLIENT_ID` | ✅ | — | OAuth client ID (Web application). |
| `GOOGLE_CLIENT_SECRET` | ✅ | — | OAuth client secret. Stays server-side. |
| `SESSION_SECRET` | ✅ | — | 32+ chars (`openssl rand -base64 32`). Derives every key. |
| `POSTGRES_PASSWORD` | ✅ | — | Password of the bundled database. |
| `AORTA_TIMEZONE` | | `Europe/Paris` | Your IANA zone. |
| `AORTA_GOAL_STEPS` | | `10000` | Daily step goal used by the effort score. |
| `AORTA_GOAL_ZONE_MINUTES` | | `22` | Daily Active Zone Minutes goal. |
| `AORTA_GOAL_SLEEP_MINUTES` | | `480` | Nightly sleep goal. |
| `AORTA_DEMO` | | `0` | Enables "Try with sample data". Keep off in production. |
| `AORTA_PORT` | | `8080` | Host port published by Compose. |

### Google setup

1. **APIs & Services → Library**: enable the **Google Health API**.
2. **Credentials → Create credentials → OAuth client ID**, type **Web application**.
3. **Authorised redirect URIs**: add `<APP_URL>/api/auth/callback`.
4. **OAuth consent screen**: add your Google account as a **test user**.

> [!IMPORTANT]
> All Google Health scopes are **restricted**. Until the app passes Google's privacy and security review, sign-in works only for allow-listed test users (100 max).

Scopes requested (read-only):
`openid` · `email` · `profile` · `googlehealth.activity_and_fitness.readonly` · `googlehealth.health_metrics_and_measurements.readonly` · `googlehealth.sleep.readonly` · `googlehealth.profile.readonly`

## Connect Claude

Open the setup page, sign in, then click **Générer**. You get a link of the form:

```
https://<your-host>/api/mcp?token=aor_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

| Client | How |
|---|---|
| **claude.ai** | Settings → Connectors → *Add custom connector* → paste the link |
| **Claude Desktop** | Connectors added on claude.ai sync automatically, or add it the same way |
| **Claude Code** | `claude mcp add --transport http aorta "<link>"` |

> [!WARNING]
> The link is a bearer secret: anyone holding it can read your health data until you revoke it. It is displayed **once**.

## MCP tools

All tools are read-only. The first five accept `days` (integer, 7–90, default `30`).

| Tool | Returns |
|---|---|
| `get_health_summary` | Today's scores (recovery, sleep, effort, energy left, stress band), last night, today's totals, latest vitals. **Start here.** |
| `get_daily_summaries` | One row per day, newest first: steps, AZM, distance, energy, resting HR, HRV, breathing rate, SpO₂, skin-temperature deviation. |
| `get_sleep_nights` | Every night: start/end, minutes asleep/awake, efficiency, sleep score, minutes per stage. |
| `get_workouts` | Sessions: type, times, duration, distance, pace, average/max HR, energy, steps. |
| `get_score_history` | Recovery, sleep and effort recomputed per day, comparable day to day. |
| `get_biological_age` | **Aorta Age** — WHOOP-style biological age over 6 months from the nine WHOOP contributors (sleep duration & consistency, steps, HR zones 1-3 & 4-5, strength, VO₂ max, resting HR, lean mass), with Pace of Aging from the last 30 days. Takes `birthDate` / `sex` or reads them from the profile. |

<details>
<summary>Example: <code>get_health_summary</code></summary>

```json
{
  "syncedAt": "2026-11-23T11:09:37+01:00",
  "timeZone": "Europe/Paris",
  "scores": {
    "recovery": 66,
    "sleep": 92.9,
    "effort": 66.9,
    "energyPercentLeft": 36.5,
    "stress": { "level": 16, "band": "low", "minutes": { "low": 462, "moderate": 208, "high": 0 } }
  },
  "lastNight": {
    "date": "2026-11-23",
    "start": "2026-11-22T22:43:00+01:00",
    "end": "2026-11-23T07:05:00+01:00",
    "minutesAsleep": 441,
    "efficiencyPercent": 88,
    "score": 93,
    "stageMinutes": { "deep": 84, "rem": 104, "light": 248, "awake": 36 }
  }
}
```
</details>

> [!NOTE]
> Scores are Aorta's own estimates derived from heart rate, HRV and sleep. The Google Health API exposes no recovery, readiness or stress score.

## HTTP API

Lumen-compatible. JSON in and out, `Cache-Control: no-store` on every response carrying data.

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/auth/google` | — | Start OAuth (PKCE) |
| `GET` | `/api/auth/callback` | — | OAuth redirect target |
| `GET` | `/api/auth/session` | cookie | Session state and configuration |
| `POST` | `/api/auth/signout` | cookie | Revoke Google, all links, all sessions |
| `POST` | `/api/auth/demo` | — | Demo session (`AORTA_DEMO=1` only) |
| `GET` `POST` `DELETE` | `/api/auth/mcp-token` | cookie | List / mint / revoke MCP links |
| `GET` `PATCH` | `/api/profile` | cookie | Read / set birth date |
| `GET` | `/api/health/snapshot?days=&source=cache` | cookie or Bearer | One full sync, or the cached one |
| `GET` | `/api/health/workout-heart-rate?start=&end=` | cookie or Bearer | Per-minute heart rate (≤ 12 h) |
| `POST` | `/api/health/diagnostics` | cookie | Raw probes of every data type |
| `POST` | `/api/mcp?token=` | token or Bearer | MCP Streamable HTTP |
| `GET` | `/healthz` | — | Liveness |

## Architecture

```mermaid
flowchart LR
  B[Browser] -- cookie --> A[Aorta · Axum]
  C[Claude] -- "/api/mcp?token" --> A
  A -- "OAuth + PKCE" --> G[(Google OAuth)]
  A -- "dailyRollUp · list" --> H[(Google Health API v4)]
  A -- "sqlx" --> P[(PostgreSQL 19)]
```

```
src/
├── main.rs          boot, migrations, graceful shutdown, `aorta health`
├── config.rs        environment
├── crypto.rs        AES-GCM, HMAC, HKDF, PKCE
├── oauth.rs         Google OAuth 2.0
├── store.rs         users, grants, sessions, MCP links, snapshot cache
├── web.rs           HTTP routes
├── mcp.rs           JSON-RPC + the five tools
├── assets.rs        embedded page and icons
├── google/          client · DTO decoding · sync fold
└── health/          models · scores · sample data · time
```

## Security

- **Tokens at rest:** Google access and refresh tokens are sealed with AES-256-GCM. Session cookies and MCP links are stored only as HMAC-SHA256 digests, so a database dump yields no working credential.
- **Key schedule:** HKDF derives separate encryption and hashing keys from `SESSION_SECRET`. Rotating it invalidates every session, link and grant at once.
- **Browser:** tokens never reach the page. Cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` when `APP_URL` is HTTPS. Strict CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- **OAuth:** authorization code + PKCE (S256) with a state cookie compared in constant time.
- **Least privilege:** read-only Health scopes; the container runs as `nonroot` on distroless.

To report a vulnerability, open a private security advisory rather than a public issue.

## Deployment

The Compose file is production-ready behind any TLS-terminating reverse proxy:

1. Set `APP_URL` to the public HTTPS origin and register `<APP_URL>/api/auth/callback` in Google Cloud.
2. Proxy `https://<host>` to the container's port `8080`.
3. If the setup page sits behind an SSO gateway, **exempt `/api/mcp`**: Claude authenticates with the link's token and cannot pass an interactive login.

Data lives in `./data/postgres`. Back up that directory, or `pg_dump` the `aorta` database.

## Development

```bash
cargo build                       # or, without a local toolchain:
docker run --rm -v "$PWD:/src" -w /src rust:1-slim-bookworm cargo build
docker compose up -d --build      # full stack
```

### Deploying to a server

`deploy.sh` cross-compiles the image on your machine for the server's CPU (BuildKit cache mounts keep rebuilds to seconds), ships it over SSH and restarts the container. The server never compiles.

```bash
printf 'DEPLOY_HOST=user@server\nDEPLOY_PORT=22\nDEPLOY_DIR=/srv/aorta\n' > .deploy.env
./deploy.sh
```

## Acknowledgements

Scoring model, data fold and tool design come from [Lumen](https://github.com/alexdissi/lumen). Google Health is a trademark of Google LLC; Aorta is not affiliated with Google or Anthropic.

## License

[MIT](LICENSE) © 2026 Alexandre Dissi
