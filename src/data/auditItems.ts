export type AuditSeverity = 'Critical' | 'High' | 'Medium';

export type AuditDomain =
  | 'Architecture'
  | 'Altare Hosting'
  | 'Anti-Cheat'
  | 'i18n & RTL'
  | 'Auth & OTP'
  | 'UX & Alerts';

export interface AuditItem {
  id: string;
  domain: AuditDomain;
  severity: AuditSeverity;
  title: string;
  gap: string;
  impact: string;
  fix: string;
  contractRule: string;
}

export const AUDIT_ITEMS: AuditItem[] = [
  {
    id: 'AUD-01',
    domain: 'Architecture',
    severity: 'Critical',
    title: 'Next.js App Router vs Capacitor Static Export Conflict',
    gap: 'Combining server components/API routes with Android Capacitor inside a single Next.js app breaks `output: "export"` builds.',
    impact: 'Capacitor Android builds fail at compile time or silently lose API route handlers when bundled inside WebView.',
    fix: 'Enforce strict workspace separation: static client bundle (`apps/web` built with `output: "export"` + client-side API adapter) targeting Web & Capacitor, and standalone Node.js API (`apps/api`) deployed to Altare.',
    contractRule: 'Zero Next.js Route Handlers inside the Capacitor bundle; all network calls pass through `GameApiClient` with `NEXT_PUBLIC_API_BASE_URL` or mock adapter.'
  },
  {
    id: 'AUD-02',
    domain: 'Altare Hosting',
    severity: 'Critical',
    title: 'In-Server Next.js Builds Cause Free-Tier OOM Crashes',
    gap: 'Running `next build` or TypeScript compilation on low-RAM Altare free-tier containers exhausts memory and kills the process.',
    impact: 'Deployments loop on SIGKILL (Exit 137) and leave the production API offline.',
    fix: 'Build both `apps/web` and `apps/api` in CI (GitHub Actions) before pushing compiled artifacts (`dist/`). Altare runs only `node dist/server.js` with minimal runtime dependencies.',
    contractRule: 'No `devDependencies` or bundler execution on Altare runtime container; expose `GET /healthz` returning process uptime and DB reachability.'
  },
  {
    id: 'AUD-03',
    domain: 'Altare Hosting',
    severity: 'Critical',
    title: 'Ephemeral Container Disk & In-Memory State Loss',
    gap: 'Storing active match timers, OTP codes, SQLite files, or Socket.io rooms in container RAM/disk wipes progress on restart or idle sleep.',
    impact: 'Players lose coins, matches freeze mid-turn, and OTP verification fails across restarts.',
    fix: 'Decouple persistence to an external managed Postgres (e.g., Neon/Supabase free tier) with durable `turn_deadline_at` timestamps and idempotency keys. Replace fragile in-memory cron timers with lazy deadline evaluation on request.',
    contractRule: 'Server stays completely stateless; every turn expiration and daily match reset computes cleanly from UTC timestamps stored in Postgres.'
  },
  {
    id: 'AUD-04',
    domain: 'Anti-Cheat',
    severity: 'Critical',
    title: 'Client-Side Answer Exposure & DevTools Snooping',
    gap: 'Returning `correctOptionId`, answer hashes without server salt, or question explanations in the active round response leaks answers.',
    impact: 'Users inspect Network tab to score 100% instantly, destroying competitive integrity and coin economy.',
    fix: 'Split question DTOs strictly: `ClientQuestionDTO` omits `correctOptionId` and `explanation`. Reveal them strictly after the server records the finalized submission or deadline expiry.',
    contractRule: 'Automated schema assertion rejects any active-question payload containing `correctAnswerId`, `correctOptionId`, `isCorrect`, or `answerIndex`.'
  },
  {
    id: 'AUD-05',
    domain: 'Anti-Cheat',
    severity: 'Critical',
    title: 'Clock Skew & Replay Attacks on Answer Submission',
    gap: 'Accepting client-sent `elapsedMs`, `submittedAt`, or `score` lets modified clients fake instant answers or double-submit winning answers.',
    impact: 'Spoofed speed bonuses, duplicate coin payouts, and corrupted match turn transitions.',
    fix: 'Server records `questionIssuedAt` on `POST /duel/:id/round/start` and computes elapsed time strictly on the server with a bounded 1.2s network grace window. Enforce `UNIQUE (round_id, question_id, player_id)` for atomic idempotency.',
    contractRule: 'Any request with tampered score fields, duplicate `(round_id, question_id)`, or `serverNow > deadline + graceMs` returns explicit error code and zero points.'
  },
  {
    id: 'AUD-06',
    domain: 'Anti-Cheat',
    severity: 'High',
    title: 'Race Conditions on Coin, Energy & Daily Match Deduction',
    gap: 'Read-then-write balance checks allow parallel `POST /duel/start` requests to bypass energy costs or daily free-match caps.',
    impact: 'Players can spawn unlimited free matches and inflate currency balances.',
    fix: 'Wrap match creation in a Postgres transaction using conditional atomic `UPDATE accounts SET energy = energy - $1 WHERE id = $2 AND energy >= $1 RETURNING energy` plus an idempotency header `X-Idempotency-Key`.',
    contractRule: 'Ledger entries are append-only; balances never go negative even under 10 concurrent match-start requests.'
  },
  {
    id: 'AUD-07',
    domain: 'Auth & OTP',
    severity: 'Critical',
    title: 'Contradiction: Phone Sync Listed While SMS OTP Is Out of Scope',
    gap: 'Settings spec lists "Gmail/phone sync" and 2FA OTP simultaneously, while SMS OTP is explicitly out of scope.',
    impact: 'Broken UI promises, dead phone-verification buttons, and confused QA expectations.',
    fix: 'Introduce an abstract `OtpProvider` interface with `EmailOtpProvider` (active in prod/mock) and `SmsOtpProviderStub` (returns `SMS_PROVIDER_NOT_CONFIGURED`). Hide or label phone OTP clearly as unavailable in this release via feature flag `ENABLE_SMS_OTP=false`.',
    contractRule: 'UI never enters a dead-end phone OTP spinner; changing target only switches between active channels when SMS flag is off.'
  },
  {
    id: 'AUD-08',
    domain: 'Auth & OTP',
    severity: 'High',
    title: 'Missing OTP Brute-Force, Expiry & Resend Lockout Rules',
    gap: 'OTP flow lists countdown, resend cooldown, and invalid/expired errors, but omits attempt caps, code hashing, and single-use invalidation.',
    impact: '6-digit OTPs (1M combinations) can be brute-forced without throttling or replayed after use.',
    fix: 'Store only HMAC-SHA256 hashed OTP codes with 120s TTL, 30s resend cooldown, max 5 failed attempts before 15-minute lockout, and instant invalidation on resend or success. Compare digests with `timingSafeEqual`.',
    contractRule: 'After 5 wrong codes the state transitions to `LOCKED` and rejects even the previously valid code until cooldown expires.'
  },
  {
    id: 'AUD-09',
    domain: 'Auth & OTP',
    severity: 'High',
    title: 'Guest Account Warning & Account-Conflict Merge Ambiguity',
    gap: 'Spec mentions both guest warning and account-conflict notice without specifying whether progress merges, overwrites, or aborts.',
    impact: 'Silent data loss of coins, avatars, or active duels when linking Gmail to an already-bound account.',
    fix: 'Never auto-merge accounts silently. Present a two-option explicit resolution dialog: keep existing cloud account (discards guest progress after typed/clear confirmation) or cancel link and return to guest session.',
    contractRule: 'Account linking requires explicit `resolution: "keep_cloud" | "abort"` flag; server rejects ambiguous link calls with `409 ACCOUNT_CONFLICT`.'
  },
  {
    id: 'AUD-10',
    domain: 'i18n & RTL',
    severity: 'High',
    title: 'Strict Pure-Persian Rule vs Mixed Technical Strings & Bidi Drift',
    gap: 'Zero bilingual labels in Persian UI can still fail via hardcoded English error strings, email/timer direction flip, or `ml-`/`mr-` CSS classes.',
    impact: 'Flipped arrows, broken mixed strings (e.g., countdown timers reversed), and English leaks in production `fa` builds.',
    fix: 'Ban physical directional utilities (`ml-`, `mr-`, `pl-`, `pr-`, `left-`, `right-`) in favor of CSS logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`). Wrap emails/OTP digits/timers in `dir="ltr" class="tabular-nums"` islands. Run an automated key-parity and Latin-leak lint check on `fa.json`.',
    contractRule: 'CI test fails if `fa.json` is missing any key from `en.json` or contains parenthetical Latin text like `(Settings)`.'
  },
  {
    id: 'AUD-11',
    domain: 'i18n & RTL',
    severity: 'Medium',
    title: 'Theme & RTL Flash of Unstyled Content (FOUC) on Boot',
    gap: 'Switching `lang`, `dir`, and theme (`Game Dark`, `High-Contrast Light`, `System`) inside `useEffect` flashes the wrong direction and palette on load.',
    impact: 'Jarring layout jump on every refresh and WebView cold start.',
    fix: 'Read saved locale and theme synchronously via a tiny inline pre-hydration script in `<head>` (setting `document.documentElement.lang`, `.dir`, and `.dark` class) before React mounts.',
    contractRule: 'Tailwind v4 uses `@custom-variant dark (&:where(.dark, .dark *));` with zero `!important` color inversion overrides.'
  },
  {
    id: 'AUD-12',
    domain: 'UX & Alerts',
    severity: 'High',
    title: 'Avatar Equip Validation & Locked Item Randomization Leak',
    gap: 'Client-side Avatar Builder could accidentally randomize into locked items or allow forged `POST /avatar/equip` requests referencing unowned IDs.',
    impact: 'Free access to premium cosmetics and broken "Save & Equip" error recovery.',
    fix: 'Randomize strictly filters to `item.owned === true`. Server validates every equipped layer ID against the player’s entitlement table and returns `403 ITEM_LOCKED` on forged IDs, rolling back optimistic previews.',
    contractRule: 'Avatar save endpoint atomically verifies ownership of `hat`, `hairStyle`, `hairColor`, `eyeColor`, `mouth`, and `frame`.'
  },
  {
    id: 'AUD-13',
    domain: 'UX & Alerts',
    severity: 'Medium',
    title: 'In-Duel DND Suppressing Inbox History vs Banner Display',
    gap: 'Ambiguity over whether DND drops incoming alerts completely or merely silences live banners/SFX during active duels.',
    impact: 'Players miss opponent turn completions and friend invites silently if DND drops events.',
    fix: 'Separate persistence from presentation: events disabled in Notification Preferences are not pushed (except critical account security). Events allowed in preferences are always written to the inbox, while active In-Duel DND suppresses intrusive toasts, haptics, and SFX until the duel ends.',
    contractRule: 'Every alert dispatch returns `{ storedInInbox, showedBanner, playedSound, reason }` deterministically.'
  },
  {
    id: 'AUD-14',
    domain: 'Anti-Cheat',
    severity: 'Medium',
    title: 'Daily Match Limit Reset Timezone Ambiguity',
    gap: 'Spec refers to "daily/new-match limit resets" without pinning a canonical timezone or reset boundary.',
    impact: 'Users in Tehran (UTC+3:30) see resets at 03:30 AM unexpectedly or exploit local device clock changes to farm extra matches.',
    fix: 'Compute daily limits strictly from server UTC clock mapped to an explicit product reset policy (`00:00 Asia/Tehran` stored as UTC instant `nextResetAt`). Expose `nextResetAt` ISO timestamp to the UI for countdown rendering.',
    contractRule: 'Changing client system clock never triggers an early daily reset or extra energy regeneration.'
  },
  {
    id: 'AUD-15',
    domain: 'Altare Hosting',
    severity: 'Medium',
    title: 'Heavy WebSocket Fanout vs Polling Cost on Free Tier',
    gap: 'Maintaining thousands of persistent WebSocket connections or tight 1s polling loops exhausts free-tier memory and Postgres pool limits.',
    impact: 'Connection exhaustion errors (`too many clients`) and throttled responses.',
    fix: 'Turn-based trivia duels do not require continuous 60fps sockets. Use lightweight ETag/cursor-based polling (`15s` in lobby, paused on `document.hidden`, instant refresh on focus/push) with a capped Postgres pool (`max: 5`).',
    contractRule: 'Zero background polling when app tab/WebView is backgrounded; mock mode simulates opponent replies locally.'
  },
  {
    id: 'AUD-16',
    domain: 'UX & Alerts',
    severity: 'Medium',
    title: 'Stitch `data-slot` Baseline & Delete-Account Safety',
    gap: 'Refactoring screens risks dropping Stitch `data-slot` attributes; logout/delete-account dialogs lack destructive confirmation friction.',
    impact: 'Visual regression tests fail and accidental taps permanently wipe progress.',
    fix: 'Lock all Stitch `data-slot` names in a typed constant registry verified by Playwright/DOM checks. Account deletion requires an explicit two-step confirmation with cooldown/grace period note, while preserving `prefers-reduced-motion` compliance across every animation.',
    contractRule: 'Zero broken `data-slot` hooks on Lobby shell; `prefers-reduced-motion: reduce` flattens all transitions to <= 0.01ms.'
  }
];
