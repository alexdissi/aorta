# Aorta

Your Google Health data (Fitbit, Pixel Watch), read for you and your AI: recovery, sleep, activity and health age computed against your own baseline, plus a private MCP link for Claude, ChatGPT or Gemini. French and English, light and dark.

## Monorepo

```
apps/api       Rust (axum 0.8, sqlx, PostgreSQL 19): API, MCP server, Google sync,
               and the static server for the two front ends below
apps/web       The app at /app: Vite + React 19 + coss ui (Base UI + Tailwind v4), client-only SPA
apps/landing   The landing at /: Astro, fully static, AVIF/WebP images, no client framework
```

One Docker image builds all three and one Rust binary serves them:

| Path | Served from |
|---|---|
| `/`, `/en/` | `apps/landing` build (HTML `no-cache`, `/_astro/*` immutable) |
| `/app/*`, `/privacy`, `/terms` | `apps/web` build (`/app/assets/*` immutable) |
| `/api/*` | Rust handlers, including `/api/mcp` |

PostgreSQL stores your history, so it keeps growing past Google's window.

## Sections

| Section | What it answers |
|---|---|
| Today | Push or rest? Effort target, the contributors behind the score, tonight's bedtime, signals, what works for you |
| Sleep | Hypnogram, stages against your 30-night range, bedtime/wake vs usual, sleep bank, regularity, need tonight, night history |
| Recovery | Score and contributors, overnight signals (possible illness, fatigue, low SpO₂), HRV / RHR / breathing / SpO₂ / skin-temp trends with your normal band, calendar |
| Activity | Effort vs target, weekly active-minute rings, load chart, 7 d / 28 d load ratio, workouts with HR zones |
| Longevity | Aorta Age = [Coachable Health Age](https://arxiv.org/abs/2611.08568) (Google Research, 2026): resting HR, steps, sleep duration and Active Zone Minutes over 90 days with the paper's hazard ratios and collinearity weights, plus VO₂ max (FRIEND) and sleep regularity when measured; 3-month change and day-by-day history |
| Settings | Goals (sleep, bedtime, steps, active minutes), profile, language / time format / units, your AI (MCP links), sync, sign out, delete account |

Aorta also embeds the Aorta MCP server: create a link under Settings → AI and add it to Claude, ChatGPT or Gemini (CLI) as a custom MCP connector. The six Aorta tools (`get_health_summary`, `get_daily_summaries`, `get_sleep_nights`, `get_workouts`, `get_score_history`, `get_biological_age`) read straight from Postgres instead of calling Google on each question.

A day strip on every section lets you browse any past day (`?date=YYYY-MM-DD`).

## Why it is fast

- Google is synced in the background (6-month backfill on first sign-in, then 10 days every 20 minutes) into Postgres. Pages never wait on Google.
- `/api/dashboard` is computed from Postgres in ~20 ms, cached in memory per user/range/day, and served with an ETag (304 in ~3 ms).
- The SPA persists its query cache in `localStorage`, so the last dashboard paints instantly and revalidates quietly.

## Run

```bash
cp .env.example .env        # Google OAuth client, SESSION_SECRET, POSTGRES_PASSWORD
docker compose up -d --build
open http://localhost:8484        # landing; the app is at /app
```

Add `<APP_URL>/api/auth/callback` to the OAuth client's authorised redirect URIs. `AORTA_DEMO=1` enables "Explore the demo" with generated data.

Development:

```bash
cd apps/web && bun install && bun dev          # app, proxies /api to localhost:8080
cd apps/landing && bun install && bun dev      # landing on :4321
```

Deploy to an x86 server: `docker buildx build --platform linux/amd64 -t aorta-app:latest --load .`, then `docker save` / `docker load` it on the host and `docker compose up -d`.

## API

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/auth/google`, `/api/auth/callback` | OAuth (PKCE) |
| `GET` | `/api/auth/session` | Session state |
| `POST` | `/api/auth/signout`, `/api/auth/demo` | Sign out, demo session |
| `GET` | `/api/dashboard?range=7\|14\|30\|90&date=` | Everything a page needs, one call |
| `GET` `POST` | `/api/sync` | Sync status, trigger a sync |
| `GET` `PATCH` | `/api/settings` | Goals, language, units |
| `GET` `PATCH` | `/api/profile` | Birth date, sex |
| `DELETE` | `/api/account` | Erase the account and revoke Google |
| `GET` `POST` `DELETE` | `/api/auth/mcp-token` | List / mint / revoke MCP links |
| `POST` | `/api/mcp?token=` | MCP Streamable HTTP |

Scores are estimates computed by Aorta; Google Health exposes no recovery, strain or stress score. Not medical advice.
