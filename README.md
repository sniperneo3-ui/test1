# Trivia Duel

pnpm workspace for a turn-based trivia game: `apps/web` is a static-export Next.js client with a Capacitor Android wrapper, `apps/api` is a standalone Node.js + TypeScript service, and `packages/shared` contains shared DTOs and contracts.

## Requirements

- Node.js 22.6+ (native TypeScript stripping is used by the API runtime)
- pnpm 10+
- PostgreSQL 15+

## Local development

```powershell
corepack enable
pnpm install
Copy-Item .env.example .env
Copy-Item apps/web/.env.local.example apps/web/.env.local
node --env-file=.env apps/api/scripts/smoke-db.mjs
pnpm dev
```

Set `DATABASE_URL`, `JWT_SECRET` and `OTP_HMAC_SECRET` before starting the API. Both secrets must contain at least 32 characters. `PG_POOL_MAX` is fixed at `5`; the API rejects other values. `PORT` defaults to `8080`; set `WEB_ORIGIN` to the exact web origin to enable browser CORS. Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` and `SMTP_FROM` to deliver email OTPs; without an SMTP provider the endpoint explicitly returns an unavailable error. Access tokens are HS256 JWTs with audience `trivia-duel`, subject set to the player id, and an expiration. Provision player rows and item ownership through trusted account/admin workflows; the public API never accepts player IDs from request bodies.

`apps/api/scripts/smoke-db.mjs` connects directly through the Node `pg` driver, so local `psql` and Docker are not required. It takes an advisory lock, applies `001_init.sql` and then `002_match_lifecycle.sql` transactionally, records applied versions, and verifies the required tables. It is safe to rerun; both SQL migrations are idempotent. Run it before starting the API to apply migrations. To additionally check a running API, set `API_HEALTH_URL` (for example, `$env:API_HEALTH_URL = 'http://localhost:8080/healthz'`) and run the script again. Supply hosted PostgreSQL credentials through `DATABASE_URL`; do not commit a populated `.env`.

SMS OTP is intentionally unavailable: keep `ENABLE_SMS_OTP=false`. The API uses `SmsOtpProviderStub` and returns `SMS_PROVIDER_NOT_CONFIGURED` rather than reporting a false delivery success.

The web app uses a local mock lobby unless `NEXT_PUBLIC_GAME_API_URL` is set and the host supplies `window.triviaDuelAuth.getAccessToken()` (for example, from the platform's authenticated session/secure-storage bridge). With both configured, it uses HTTP polling. The API lobby endpoint sends ETags and the web client polls every 15 seconds only while the document is visible.

The web app maps the Stitch Lobby, Categories, Duel, Result, Profile, Avatar Builder, Settings, and Overflow Drawer screens to React components. Shared visual tokens are in `apps/web/src/styles/stitch-tokens.css`; keep the six required lobby `data-slot` attributes and the `STITCH_MERGE_SLOT` markers when applying future Stitch markup.

## Production and Android

Apply `001_init.sql` and then `002_match_lifecycle.sql` before deploying `apps/api`. Start the service with `pnpm --filter @trivia-duel/api start`; it loads the root `.env` and runs directly on Node without a runtime TypeScript build. The server uses a PostgreSQL pool capped at five connections and exposes `GET /healthz`.

Build the web client with `pnpm --filter @trivia-duel/web build`; the static site is emitted to `apps/web/out`. To add/sync the native Android target after dependencies are installed, run `pnpm --filter @trivia-duel/web exec cap add android`, then `pnpm --filter @trivia-duel/web cap:sync`.

## Verification

```powershell
pnpm test
pnpm typecheck
pnpm --filter @trivia-duel/web build
```

The API test suite runs the existing QA-01–QA-20 scenarios plus API security and duel-timing checks. Stitch presentation can be merged in `apps/web/src/styles/stitch-tokens.css` and at the marked `STITCH_MERGE_SLOT` locations; preserve the six lobby `data-slot` attributes.
