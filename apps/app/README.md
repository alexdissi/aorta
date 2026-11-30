# Aorta app

TanStack Start, TanStack Query, TanStack Form, TanStack Store, Zod Mini and coss ui. Same layout as `citegram_app`: features hold their components, schemas and services, routes only wire loaders and pages.

```bash
cd ../api && docker compose up -d
bun install
bun run dev
```

The app runs on http://localhost:5180/app and proxies `/api` to the Go API on :8091. Emails are written to the API logs (`docker logs aorta-api-api-1`).

```bash
bun run check
bun run typecheck
```

## Translations

Paraglide JS compiles `messages/fr.json` and `messages/en.json` into typed functions (`m.login_title()`), so only the messages a page uses reach the bundle. The locale comes from the `aorta-lang` cookie shared with the landing, then the browser language, then French. Add a key to both files and use it through `import { m } from "#/paraglide/messages.js"`.
