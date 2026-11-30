# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Public product. Anyone with a Google wearable (Fitbit, Pixel Watch, other devices feeding Google Health) signs in with their Google account and reads their own data. Two moments of use carry equal weight: a quick morning check on the phone ("how did I sleep, how hard can I go today") and a longer review on a computer (trends, what works, longevity).

## Product Purpose

Aorta turns raw Google Health data into decisions: how recovered the user is this morning and why, how much effort today can take, when to go to bed tonight, whether training load is healthy, and which habits measurably move their own numbers. Success is a user who opens it each morning and changes something (bedtime, intensity) because of it.

## Positioning

WHOOP, Oura and Bevel give this kind of reading, but only for their own hardware or Apple Health. Aorta gives it to Google Health wearers, computes everything against the user's own baseline rather than population averages, keeps a growing history in its own Postgres database (Google only returns a short window), and is self-hostable. It is the app for the Aorta API: the same Google Health data also reaches the user's AI (Claude, ChatGPT, Gemini) through a private MCP link.

## Operating Context

- Client-only SPA (Vite + React + coss ui), served by a Rust API (axum) backed by PostgreSQL 19. No SSR.
- Data syncs from the Google Health API in the background (six-month backfill on first sign-in, then incremental every 20 minutes).
- Sections: Today, Sleep, Recovery, Activity, Longevity (Aorta Age), Settings.
- Languages: French and English, switchable.

## Capabilities and Constraints

- Read-only Google Health scopes; these are restricted scopes, so the public launch depends on Google's verification and requires a privacy policy.
- Available signals: daily steps, distance, active zone minutes (moderate and vigorous), active and total energy, resting / min / max / average heart rate, HRV, respiratory rate, SpO₂, skin temperature vs baseline, sleep sessions with stages, workouts with HR zones, VO₂ max, weight and body fat, today's minute heart rate.
- Not available: Google exposes no recovery, readiness, strain or stress score. Aorta computes them and must label them as estimates. No per-night HR or HRV curves.
- Wording is AI-neutral: talk about "your AI" and name Claude, ChatGPT and Gemini together, never Claude alone. The product is named Aorta.
- Settings must cover: goals (sleep duration, target bedtime, steps, active minutes), profile (birth date, sex), language and units (FR/EN, 24 h/12 h, km/mi), account and sync (last sync, devices, force sync, sign out, delete data).
- Demo mode with generated data exists for exploring without a Google account.

## Brand Commitments

- Aorta logo: an aortic arch with three branches, gradient #ff2e63 → #ff9a6b, on a near-black rounded tile (#0b0b0e / #1b1418). Aorta's identity derives from it.
- The user explicitly rejected a generic card-grid dashboard as "UI slop" and pointed to WHOOP, Bevel and Oura as the bar.

## Evidence on Hand

- Logo assets: `public/icon.svg`, `public/mark.svg`, `public/favicon.svg`, PNG icons.
- No testimonials, customers, press or metrics exist; never fabricate them.

## Product Principles

1. A decision before a number: every screen leads with what to do, then why.
2. Your normal, not the average: compare to the user's own baseline and show that range.
3. Honest estimates: computed scores are labelled as such; missing data is said plainly, never faked.
4. Instant: cached data paints immediately, fresh data revalidates quietly.
5. Depth on demand: the morning glance fits one screen; detail lives in each section.
