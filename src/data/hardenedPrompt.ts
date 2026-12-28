export interface PromptSection {
  id: string;
  title: string;
  content: string;
}

export const HARDENED_PROMPT_SECTIONS: PromptSection[] = [
  {
    id: 'role',
    title: '01. Role, Stack & Monorepo Boundary',
    content: `You are implementing a production-grade multiplayer turn-based trivia duel game (Quiz of Kings style) targeting Web and Android (Capacitor-ready).

Architecture (STRICT):
- Use a pnpm/npm workspace monorepo:
  - apps/web: Next.js App Router (TypeScript, Tailwind CSS v4) configured with \`output: "export"\` and \`images: { unoptimized: true }\` so the exact same static bundle serves Web and Capacitor Android. ZERO Next.js API Route Handlers inside apps/web.
  - apps/api: Standalone Node.js + Express/Fastify (TypeScript) server deployed to Altare free tier. Zero Next.js dependencies.
  - packages/shared: Pure TypeScript DTOs, Zod validation schemas, error codes, Avatar item catalog, and i18n key types shared between web and api.
- Build Strategy for Altare Free Tier:
  - NEVER run \`next build\` or \`tsc\` on the Altare runtime container. Build artifacts in CI (GitHub Actions) and run only \`node dist/server.js\`.
  - Keep apps/api completely stateless. Persist all state in an external managed PostgreSQL database (connection pool max: 5). Never store matches, timers, OTPs, or SQLite files on local disk or container memory.
  - Use ETag/cursor-based polling (15s active lobby interval, paused on \`document.hidden\`, immediate refresh on visibilitychange) instead of heavy always-on WebSocket pools.
  - Expose \`GET /healthz\` returning \`{ ok: true, db: "up" | "down", serverTimeUtc }\`.`
  },
  {
    id: 'visual',
    title: '02. Stitch Visual Baseline, data-slot Contract & Theme',
    content: `Visual Baseline (DO NOT BREAK):
- Preserve the Stitch "Home / Lobby" HTML structure, all existing \`data-slot\` attributes, royal-blue patterned outer backdrop, clean inner cards, spacing rhythm, and typography/color tokens.
- Keep a centralized \`STITCH_SLOTS\` registry in \`packages/shared\` and assert all required \`data-slot\` attributes exist on the Lobby DOM in automated tests.
- Theme System: Support 3 modes: \`dark\` (Game Dark), \`light\` (High-Contrast Light), and \`system\`.
  - In Tailwind CSS v4 (\`app/globals.css\`), declare \`@custom-variant dark (&:where(.dark, .dark *));\` directly below \`@import "tailwindcss";\`.
  - NO \`!important\` CSS inversion hacks. Every surface, text, border, input, modal, and button must carry complete semantic CSS variable or \`dark:*\` pairings.
  - Inject a tiny synchronous pre-hydration script in root layout \`<head>\` to set \`lang\`, \`dir\`, and \`.dark\` from \`localStorage\` before first paint (zero FOUC).
- Motion & Accessibility:
  - Honor \`@media (prefers-reduced-motion: reduce)\` globally by flattening animations/transitions to <= 0.01ms.
  - Provide WCAG AA contrast, visible \`focus-visible\` outlines, and >= 44px mobile touch targets.`
  },
  {
    id: 'i18n',
    title: '03. Strict i18n & Dynamic RTL/LTR Isolation',
    content: `Strict Localization Contract:
- All visible copy, button labels, errors, empty states, placeholders, aria-labels, and alert messages live exclusively in \`locales/fa.json\` and \`locales/en.json\`.
- ZERO bilingual labels. ZERO parenthetical English translations inside Persian UI (e.g., never render "تنظیمات (Settings)").
- Active language dynamically switches \`<html lang="fa" dir="rtl">\` vs \`<html lang="en" dir="ltr">\` across all screens immediately without page reload.
- Use CSS logical properties strictly (\`ms-*\`, \`me-*\`, \`ps-*\`, \`pe-*\`, \`start-*\`, \`end-*\`, \`text-start\`, \`text-end\`). Ban physical \`ml-*\`, \`mr-*\`, \`pl-*\`, \`pr-*\`, \`left-*\`, \`right-*\` in UI components.
- Isolate mixed-direction tokens (emails, OTP inputs, timers, numeric codes) inside \`dir="ltr" className="tabular-nums"\` spans.
- Add a CI check ensuring 100% key parity between \`fa.json\` and \`en.json\`, zero missing interpolation variables, and zero parenthetical Latin substrings inside \`fa.json\`.`
  },
  {
    id: 'screens',
    title: '04. Screens, Settings, 2FA/OTP & Avatar Builder',
    content: `Required Screens & Flows:
1. Home / Lobby (active turns, daily match cap, coin/energy bar, quick duel CTA, inbox access)
2. Categories (filtered category selection for round drafting)
3. Duel (server-timed question card, 4 options, lifeline/lock states, turn progress)
4. Result (round summary, revealed answers strictly AFTER submission, XP/coin delta, rematch)
5. Profile (stats, match history, equipped avatar showcase, rank)
6. More / Overflow Menu (support, legal, credits, version, quick links)
7. Settings:
   - Language (\`fa\` | \`en\`), Theme (\`dark\` | \`light\` | \`system\`)
   - Audio: SFX toggle, Music toggle, Mute All (overrides SFX/Music cleanly without losing individual states)
   - Haptics: Vibration toggle + "Test Vibration" action (gracefully reports unsupported hardware on desktop browsers)
   - Account Sync: Gmail OAuth link/sync, Phone sync clearly gated behind \`ENABLE_SMS_OTP=false\` feature flag, Cloud Sync status indicator
   - Security: 2FA toggle (triggers OTP verification flow)
   - Account Warnings: Persistent guest-account banner when unlinked; explicit conflict resolution modal on \`409 ACCOUNT_CONFLICT\` (keep cloud account vs abort — NEVER silent merge)
   - Destructive actions: Logout confirmation and two-step Delete Account confirmation
   - Alerts: Per-category notification toggles + Do Not Disturb during duels
   - Support & Legal links
8. 2FA / OTP Verification State:
   - 6-digit numeric OTP input (\`dir="ltr"\`, paste support, arrow/backspace navigation, auto-focus)
   - Live expiry countdown (120s server TTL), resend cooldown (30s)
   - Explicit error states: \`INCOMPLETE\`, \`INVALID\`, \`EXPIRED\`, \`LOCKED\` (max 5 wrong attempts -> 15 min lockout)
   - Change target destination action (email active; SMS explicitly stubbed behind \`OtpProvider\` interface returning \`SMS_PROVIDER_NOT_CONFIGURED\`)
   - Store only HMAC-SHA256 hashed codes server-side; compare with \`crypto.timingSafeEqual\`; invalidate previous code on resend or success.
9. Avatar Builder:
   - Live layered preview: \`frame\`, \`hairStyle\`, \`hairColor\`, \`eyeColor\`, \`mouth\`, \`hat\`
   - Owned vs locked item visual state (never hue-only; include text label/lock icon)
   - Randomize button picks STRICTLY from \`owned === true\` items
   - Save & Equip calls server endpoint that validates ownership of every layer ID and returns \`403 ITEM_LOCKED\` on forged IDs, reverting any optimistic preview.`
  },
  {
    id: 'anticheat',
    title: '05. Server-Authoritative Anti-Cheat & Economy Ledger',
    content: `Non-Negotiable Server Rules:
- Active question DTO (\`ClientQuestionDTO\`) MUST NEVER include \`correctOptionId\`, \`answerIndex\`, \`isCorrect\`, or \`explanation\`. Reveal those strictly inside the finalized post-answer response.
- Timer Authority: On \`POST /duel/:id/round/start\`, persist \`questionIssuedAt\` and \`deadlineAt\` in Postgres. Ignore all client-sent timestamps, \`elapsedMs\`, or \`score\` values. Allow a max \`1200ms\` network grace window past \`deadlineAt\`; reject later answers with \`EXPIRED_SUBMISSION\` and 0 points.
- Replay Protection: Enforce database unique constraint \`UNIQUE (round_id, question_id, player_id)\` and return \`DUPLICATE_SUBMISSION\` on replays.
- Atomic Economy & Daily Resets:
  - Start-match energy/coin deduction runs inside a DB transaction using conditional \`UPDATE accounts SET energy = energy - $cost WHERE id = $id AND energy >= $cost\`.
  - Support \`X-Idempotency-Key\` header on all mutating economy/duel endpoints.
  - Daily match reset computes deterministically on the server against \`00:00 Asia/Tehran\` converted to UTC (\`nextResetAt\`). Client clock changes have zero effect.
  - Append-only \`ledger_entries\` table records every coin/energy credit and debit.`
  },
  {
    id: 'alerts',
    title: '06. Alerts, In-App Inbox & DND Dispatch Contract',
    content: `Alert Engine:
- Supported event types:
  - \`opponent_turn_completed\`
  - \`friend_invite\`
  - \`match_finished\`
  - \`daily_limit_reset\`
- Preference & DND Matrix:
  - If event type is disabled in Notification Preferences -> do not show banner or play sound (skip inbox write except security notices).
  - If event type is enabled AND player is currently inside an active Duel with DND enabled -> write silently to In-App Inbox, suppress live banner toast, sound, and haptic.
  - Otherwise -> write to Inbox AND trigger banner/sound/haptic honoring Mute All.
- Return deterministic dispatch metadata: \`{ storedInInbox, showedBanner, playedSound, triggeredHaptic, reason }\`.`
  },
  {
    id: 'mock',
    title: '07. Local Mock / Bot Mode & Out-of-Scope Stubs',
    content: `Adapter Contract (\`NEXT_PUBLIC_USE_MOCK=true\`):
- Define a single \`GameApiClient\` interface in \`packages/shared\`.
- Provide two implementations: \`HttpGameApiClient\` (targets Altare Node.js API) and \`MockGameApiClient\` (offline deterministic bot opponent, server-authoritative mock timer, hashed OTP simulator, avatar ownership validator, and alert/DND dispatcher persisted to localStorage).
- Explicitly stub out SMS OTP via \`SmsOtpProviderStub implements OtpProvider\` returning \`{ ok: false, code: "SMS_PROVIDER_NOT_CONFIGURED" }\`. Do NOT install third-party SMS SDKs in this release.
- Deliverables Required Before Merging:
  1. Unit tests for \`fa.json\` / \`en.json\` key parity & zero Latin-parenthetical leakage.
  2. OTP state-machine tests (invalid, expired, resend cooldown, 5-attempt lockout, SMS stub error).
  3. Avatar builder ownership tests (randomize owned-only, reject forged locked item equip).
  4. Anti-cheat tests (active DTO leaks no answer, late submit rejected, replay rejected, tampered score ignored, concurrent energy deduction safe).
  5. Alert/DND dispatch matrix tests for all 4 event types.`
  }
];

export function buildFullHardenedPrompt(): string {
  return HARDENED_PROMPT_SECTIONS.map((s) => `## ${s.title}\n\n${s.content}`).join('\n\n---\n\n');
}
