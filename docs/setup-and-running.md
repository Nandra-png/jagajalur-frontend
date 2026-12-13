# Setup & running — JagaJalur frontend

From a fresh clone to a running app, on macOS, Linux or Windows.
Written for a person following steps and for an AI agent that needs to know what
is safe to run and how to check itself.

The app runs in one of two modes, and that choice is the whole setup story:

| `BACKEND_URL` | Data comes from | Needs the backend? |
|---|---|---|
| empty | `src/lib/store.ts`, an in-memory demo seed | no |
| `http://127.0.0.1:4000` | the JagaJalur API (Fastify + PostgreSQL) | yes |

---

## 0. What this repository is

A Next.js 16 App Router PWA. It renders the decision board, records decisions,
issues offline Trip Cards, and proxies every API call to the backend server-side so
the browser only ever talks to one origin.

| Part | Path | Job |
|---|---|---|
| Pages | `src/app/**/page.tsx` | server-rendered screens |
| Route Handlers | `src/app/api/**/route.ts` | the browser's API; forwards to the backend |
| Adapter | `src/lib/backend/` | wire shape → screen shape, and the demo fallback |
| Components | `src/components/` | domain widgets, map, card, UI primitives |
| Middleware | `src/middleware.ts` | per-request CSP nonce |

---

## 1. Prerequisites

| Tool | Version | Why |
|---|---|---|
| Node.js | 24.x | Next 16 needs it; `next dev` and `next build` |
| npm | bundled with Node | dependency install |
| A backend | optional | only for real data; without it the app uses the demo seed |

### macOS / Linux

Install Node 24 from <https://nodejs.org>, or with Homebrew:

```bash
brew install node@24
```

### Windows

Node installs natively and `npm run dev` works from PowerShell. Git Bash and WSL
also work. Nothing in this repo is bash-only.

### Check

```bash
node -v    # v24.x
npm -v
```

An AI agent should verify these two and stop if Node is missing, rather than
installing a runtime unprompted.

---

## 2. Install dependencies

```bash
npm ci
```

`npm ci` uses `package-lock.json`, so the versions match what was tested. There is
no Python and no database to install for the demo mode.

---

## 3. Secrets (required — the app refuses to start without them)

```bash
cp .env.example .env.local
```

Then fill in three values. Generate them:

```bash
openssl rand -base64 48   # SESSION_SECRET  (min 32 chars)
openssl rand -base64 32   # PHONE_ENC_KEY   (min 16 chars)
openssl rand -base64 32   # PHONE_HMAC_KEY  (min 16 chars)
```

On Windows without `openssl`, use any cryptographically random generator
(PowerShell: `[Convert]::ToBase64String((1..48|%{Get-Random -Max 256}))`), or run
`openssl` inside Git Bash or WSL.

| Variable | Needed | Meaning |
|---|---|---|
| `SESSION_SECRET` | always | signs the session cookie; no fallback by design |
| `PHONE_ENC_KEY` | always | AES-256-GCM for leader phone numbers |
| `PHONE_HMAC_KEY` | always | HMAC fingerprint for the same numbers |
| `BACKEND_URL` | optional | `http://127.0.0.1:4000` to use the real API |
| `DEMO_MODE` | optional | `1` enables `/api/dev/sim` (still needs a session) |
| `TRUSTED_PROXY` | optional | `1` only behind a proxy that sets `X-Forwarded-For` |

The app **fails loudly** without the first three: a hardcoded fallback would be a
published key. This is intentional, not a bug.

---

## 4. Run

### Demo mode (no backend)

```bash
npm run dev          # http://localhost:3000
```

Login with the demo account in `src/lib/auth/users.server.ts`
(`pengelola.uji@jagajalur.test`). The password is in that file, server-side only;
it never reaches the browser bundle.

### With the real backend

```bash
# terminal 1 — backend
cd ../jagajalur-backend && bash scripts/dev-backend.sh

# terminal 2 — frontend
BACKEND_URL=http://127.0.0.1:4000 npm run dev
```

Then log in with an account from the backend's `org_user` table. The frontend
forwards the credentials to the API and copies its sealed cookie onto its own
response, so the browser holds one cookie for one origin and CORS stays off.

### Production build

```bash
npm run build
npm start            # or: npm start -- -p 3001
```

---

## 5. Prove it works

```bash
npm run lint                 # eslint
npx tsc -p tsconfig.json --noEmit
npm test                     # vitest, 86 tests
npm run build                # must compile
```

Manual checks that catch what tests cannot:

```bash
curl -s localhost:3000/masuk | head -5                       # 200
curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/api/gates   # 401 without a session
curl -sI localhost:3000/masuk | grep -i content-security-policy     # nonce present
```

In demo mode, `npm test` passing and `/papan/SMR` rendering is enough.
In backend mode, also check `/papan/1` shows the volcano name and the gate's
emergency contact — those two fields only exist in the API.

---

## 6. File-by-file map

### Root

| Path | What it is |
|---|---|
| `README.md` | overview, the two data sources, commands |
| `.env.example` | every variable with an empty value; committed |
| `.env.local` | your real secrets; never committed |
| `AGENTS.md` | Next.js agent rules; rewritten automatically by `next dev` |
| `next.config.ts` | headers, `/sw.js` cache rules, image domains |
| `vitest.config.ts` | test config; aliases `@` and stubs `server-only` |
| `eslint.config.mjs` | lint rules |
| `LICENSE` | MIT |

### `src/app/` — pages

| Path | Screen |
|---|---|
| `/masuk` | login |
| `/papan/[gateId]` | decision board: level, verbatim recommendation, trail strip, km cut, decision form |
| `/rombongan/[gateId]` | group registration + Trip Card issue |
| `/k/[kode]` | the card itself; public, works offline once saved |
| `/a/[kode]` | emergency message acknowledgement; public, read-only on GET |
| `/kartu` | cards saved on this device (IndexedDB) |
| `/dampak` | aggregate impact counters |
| `/` | redirect to the board |

### `src/app/api/` — Route Handlers

Every handler is the browser's only API. With `BACKEND_URL` set it forwards to the
Fastify API; without it, it answers from the demo store.

| Route | Forwards to |
|---|---|
| `auth/login`, `auth/logout`, `auth/session` | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/session` |
| `gates` | `GET /api/gates` (falls back to probing boards on older deployments) |
| `gates/[id]/board` | `GET /api/gates/:id/board` |
| `gates/[id]/checks` | `POST /api/gates/:id/checks` |
| `gates/[id]/trips` | `POST /api/gates/:id/trips` |
| `trips/[id]/status` | `POST /api/trips/:id/status` |
| `cards/[kode]` | `GET /api/cards/:code` |
| `ack/[kode]` | `GET` and `POST /api/ack/:code` |
| `alerts/[id]/ack` | `POST /api/alerts/:id/ack` |
| `impact` | `GET /api/impact` |
| `ops/health` | `GET /api/ops/health` |
| `dev/sim` | demo only; needs `DEMO_MODE=1` **and** a session |

### `src/lib/`

| File | Responsibility |
|---|---|
| `backend/client.ts` | the only place that fetches the API; forwards the HttpOnly cookie; turns a dead backend into a 503 |
| `backend/adapt.ts` | pure mapping from the wire payload to the screen types; no fetch, no React |
| `backend/source.ts` | the read/write functions pages and handlers call; demo fallback lives here |
| `store.ts` | in-memory demo seed used when `BACKEND_URL` is empty |
| `session.ts` | cookie signing/verification; asks the API for identity when a backend is set |
| `cookie-name.ts` | the single source of the cookie name, shared by writer and reader |
| `crypto.ts` | AES-256-GCM + HMAC for phone numbers; throws without key material |
| `kartu-idb.ts` | IndexedDB store for offline cards: 7-day TTL, max 20, deletable |
| `format.ts` | km formatting, decision text, strip geometry, official level labels |
| `geo.ts` | circle/sector rings, trail interpolation, contour features |
| `trip-dates.ts` | real-date, no-past, max-30-days validation |
| `decision-basis.ts` | binds a decision to the recommendation it was made against |
| `types.ts` | the shapes the screens render |
| `auth/users.server.ts` | demo credentials; `server-only`, never bundled |
| `http.ts` | problem+json helper, client-IP resolution |
| `middleware.ts` (in `src/`) | CSP nonce per request |

### `src/components/`

| Group | Files |
|---|---|
| `domain/` | `AppShell`, `PilihGerbang` (gate picker dialog), `PitaJalur` (trail strip), `StatusGunung`, `Atribusi` |
| `kartu/` | `KartuPage`, `KartuRombongan`, QR rendering, formatting |
| `peta/` | 2D map engine |
| `peta-nyata/` | MapLibre 3D map, terrain, GeoJSON helpers |
| `ui/` | `Button`, `Card`, `Field`, `Skeleton`, `StatusBanner`, `Toast`, `Hover3D` |

### `public/`

| Path | What it is |
|---|---|
| `sw.js` | service worker: cards survive offline, unversioned cache |
| `manifest.webmanifest` | PWA manifest |
| `data/jalur-semeru-osm.geojson` | sample trail geometry (OSM, ODbL) |

### `tests/`

| File | Covers |
|---|---|
| `backend-adapter.test.ts` | wire → screen mapping, timezone and id types |
| `backend-delivery.test.ts` | route-vs-record 404, delivery → alert |
| `credentials.test.ts` | no demo password in the client bundle |
| `session.test.ts` | refuses to sign without `SESSION_SECRET` |
| `crypto.test.ts` | refuses to encrypt without key material |
| `claims.test.ts` | no "live MAGMA" claim on seeded data |
| `placeholder.test.ts` | placeholders are marked as sample data |
| `decision-basis.test.ts` | a decision stays bound to its recommendation |
| `trip-dates.test.ts` | date validation rules |
| `api-hardening.test.ts` | session requirements, no booking code leak |
| `ui-fixes.test.ts`, `infra-fixes.test.ts` | accessibility and infrastructure regressions |
| `stubs/server-only.ts` | lets vitest import modules guarded by `server-only` |

---

## 7. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `SESSION_SECRET wajib diisi` | `.env.local` missing or empty | section 3 |
| `PHONE_ENC_KEY wajib diisi` | same | section 3 |
| Page renders but every API call is 401 | backend session cookie not accepted | check `BACKEND_URL`, log in again |
| `/api/gates` returns 401 in backend mode | not logged in | log in at `/masuk` |
| Everything shows "DATA CONTOH" | `BACKEND_URL` empty | set it and restart |
| `Cannot find package 'server-only'` in tests | vitest alias missing | `vitest.config.ts` must alias it to `tests/stubs/server-only.ts` |
| Map is blank | tile host unreachable | expected offline; the board still works |
| Build fails on `cookies()` | Next 16 async API | `await cookies()`; the code already does |

---

## 8. Notes for an AI agent

- **Safe:** `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm test`,
  `npm run build`, reading any file, starting `npm run dev` on a spare port.
- **Never:** print or commit `.env.local`; add a fallback secret to make the app
  start; disable the CSP or the rate limiter to make a test pass.
- Order that always works: `npm ci` → write `.env.local` → `npm run dev`.
- To test against real data you need the backend running first; see
  `jagajalur-backend/docs/setup-and-running.md`.
- After changing anything under `src/lib/backend/`, run `npm test` — the adapter
  tests are what catch a wire-shape drift.
- The service worker caches aggressively. After a deploy, a stale card is expected
  for up to 7 days; that is the design, not a bug.
