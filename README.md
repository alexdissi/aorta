# Aorta

Your Google Health data (Fitbit, Pixel Watch), read for you and your AI: recovery, sleep, activity and health age computed against your own baseline, and a connector so Claude or ChatGPT can answer with your own data. French and English, light and dark.

## Monorepo

```
apps/api       Go (Echo, pgx, PostgreSQL): API, Google Health sync, scores and insights, MCP server for Claude and ChatGPT
apps/app       The app at /app: TanStack Start + React 19 + coss ui, TanStack Query and Form, Paraglide (fr, en)
apps/landing   The landing at /: Astro, fully static
```

PostgreSQL stores your history, so it keeps growing past Google's window.

## Sections

| Section | What it answers |
|---|---|
| Today | Push or rest? Effort target, the contributors behind the score, tonight's bedtime, signals, what works for you |
| Sleep | Hypnogram, stages against your 30-night range, bedtime/wake vs usual, sleep bank, regularity, need tonight, night history |
| Recovery | Score and contributors, overnight signals (possible illness, fatigue, low SpO₂), HRV / RHR / breathing / SpO₂ / skin-temp trends with your normal band, calendar |
| Activity | Effort vs target, weekly active-minute rings, load chart, 7 d / 28 d load ratio, workouts with HR zones |
| Longevity | Aorta Age = [Coachable Health Age](https://arxiv.org/abs/2611.08568) (Google Research, 2026): resting HR, steps, sleep duration and Active Zone Minutes over 90 days with the paper's hazard ratios and collinearity weights, plus VO₂ max (FRIEND) and sleep regularity when measured; 3-month change and day-by-day history |
| Settings | Goals (sleep, bedtime, steps, active minutes), profile, language / time format / units, sync, sign out, delete account |

Ton IA connects Claude (one prefilled link) or ChatGPT to Aorta over MCP with OAuth. Eight read-only tools answer from Postgres; GPS coordinates, email and sources never leave Aorta.

## Run locally

```bash
cd apps/api && docker compose up -d --build     # API on :8091, Postgres on :5434
cd apps/app && bun install && bun run dev       # app on http://localhost:5180/app, proxies /api
cd apps/landing && bun install && bun dev       # landing on :4321
```

See `apps/api/AGENTS.md` for the API layout, sync, scores and the MCP server.

Scores are estimates computed by Aorta; Google Health exposes no recovery, strain or stress score. Not medical advice.
