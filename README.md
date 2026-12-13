# 🎁 CommitWrapped 2026

**Your developer year in review — hyped and roasted.**
A Spotify-Wrapped-style, 6-slide interactive story of your 2026 as a developer,
built for **Netlify Unwrapped — Track 2 (Theme: Year in Review)** using **both**
Netlify primitives:

1. **Netlify AI Gateway** — the story (archetype, hype, roast, predictions) is
   generated at runtime through the `openai` package with `new OpenAI()` and
   **zero hardcoded API keys**. On Netlify, the runtime injects
   `OPENAI_API_KEY` + `OPENAI_BASE_URL` automatically.
2. **Netlify Database** — every wrap, kudos reaction, and the global wall are
   persisted via `@netlify/database` (`getDatabase()` → `db.sql`), targeting
   `NETLIFY_DB_URL` automatically on Netlify.

---

## ✨ What it does

- **Two ways to wrap:**
  - **GitHub Username** — real public profile, repos, and public events from the
    GitHub REST API → active repos, total stars, top languages (%), and a coding
    chronotype (Night Owl / Early Bird / Weekend Shipper / Steady Builder).
    Results are **cached in Netlify Database** per username.
  - **Paste 2026 Wins** — for private-repo engineers: paste your wins, get the
    same story treatment.
- **6-slide story deck** (`/w/:slug` or inline): cover + archetype reveal with a
  **Hype / Roast toggle**, 2026 numbers + custom SVG language donut, top shipped
  projects, chronotype & soundtrack, 2027 prediction & holiday gift, and a
  share card.
- **Share:** Download PNG card (rendered on `<canvas>`, no CORS), copy the
  permanent `/w/:slug` link, **Regenerate Roast**, and send persisted kudos
  reactions (🔥 🚀 🎄 💀).
- **Global 2026 Developer Wall** — live aggregates (total wrapped, total kudos,
  top languages, top archetypes) + clickable cards of recent wraps.
- Keyboard `←`/`→`, tap/click navigation, progress bars, animated loading steps,
  snow/star particle backdrop on a midnight-teal-gold-coral editorial palette
  (Space Grotesk + JetBrains Mono).

## 🏗 Architecture

```
Browser (Vite + React + TS + Tailwind)
  │  POST /api/wrap · GET /api/wrap?slug= · GET /api/wall · POST /api/kudos
  ▼
netlify/functions/                     (Web Request/Response handlers)
  wrap.mjs   ──▶ GitHub REST API → metrics
             ──▶ new OpenAI()          (Netlify AI Gateway, gpt-4o-mini, JSON mode)
             ──▶ Netlify Database      (wrapped_profiles, slug = share key)
  wall.mjs   ──▶ Netlify Database      (aggregates + 12 most recent wraps)
  kudos.mjs  ──▶ Netlify Database      (wrapped_kudos + profile counters)
  _lib.mjs   ──▶ getDatabase() / db.sql, CREATE TABLE IF NOT EXISTS on first use
```

### Netlify AI Gateway — how it's used

```js
import OpenAI from 'openai';
const client = new OpenAI(); // zero hardcoded keys — Netlify injects env at runtime
const completion = await client.chat.completions.create({
  model: 'gpt-4o-mini',
  response_format: { type: 'json_object' },
  messages: [/* system + metrics prompt */],
});
```

The response is parsed as strict JSON (archetype, hype/roast, prediction,
slides…) and sanitized field-by-field. **Local-dev fallback:** when
`OPENAI_API_KEY` is *not* injected (plain local preview), the function returns
rich locally synthesized copy and reports `aiSource: 'local-fallback'` instead
of `aiSource: 'netlify-ai-gateway'` — it never crashes.

### Netlify Database — how it's used

```js
import { getDatabase } from '@netlify/database';
const db = getDatabase(); // reads NETLIFY_DB_URL automatically on Netlify
await db.sql`CREATE TABLE IF NOT EXISTS wrapped_profiles (...)`;
await db.sql`INSERT INTO wrapped_profiles (...) VALUES (...)`;
```

Tables (auto-created on first call):
`wrapped_profiles` (slug PK, username, archetype, top language, kudos counters,
full profile JSON, timestamps) and `wrapped_kudos` (one row per reaction).
Every response reports `dbSource: 'netlify-database' | 'local-memory'`
(the in-memory fallback only runs when `NETLIFY_DB_URL` isn't set locally).

## 🚀 Local development

```bash
npm install
npm run dev          # frontend only (functions degrade to local fallbacks)
npm run smoke        # Node smoke test for all 3 functions (notes mode, wall, kudos)
```

For the *real* Netlify primitives locally, use the Netlify CLI so the injected
env (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `NETLIFY_DB_URL`) is present:

```bash
npx netlify dev      # serves Vite + functions on the Netlify dev server
```

## 🌐 Deploy (1 command)

```bash
npx netlify deploy --prod --build
```

That's it. Netlify injects the AI Gateway and Database env automatically —
**no API keys to configure by hand**. `netlify.toml` wires the build
(`npm run build` → `dist`), the functions directory, `/api/*` routing to
`netlify/functions/*`, and the SPA fallback (`/* → /index.html 200`) so
`/w/:slug` share links work.

## 🧪 Verification

```bash
npm install && npm run build   # must pass clean
npm run smoke                  # wrap (notes) → GET by slug → wall → kudos ✅
```

## 🗂 Project layout

```
index.html · vite.config.ts · tailwind.config.js · netlify.toml
src/
  App.tsx                    landing, mode switcher, loading steps, wall, routing
  components/StoryDeck.tsx   6-slide player, SVG donut, canvas PNG card, kudos
  components/SnowBackdrop.tsx
  lib/api.ts                 API client (+ local dev fallback)
  lib/types.ts
netlify/functions/
  wrap.mjs  wall.mjs  kudos.mjs  _lib.mjs
scripts/smoke.mjs
```
