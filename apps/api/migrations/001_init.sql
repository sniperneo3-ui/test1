CREATE TABLE IF NOT EXISTS players (
  id text PRIMARY KEY,
  coins integer NOT NULL DEFAULT 0 CHECK (coins >= 0),
  energy integer NOT NULL DEFAULT 5 CHECK (energy >= 0),
  max_energy integer NOT NULL DEFAULT 5 CHECK (max_energy > 0),
  matches_used_today integer NOT NULL DEFAULT 0 CHECK (matches_used_today >= 0),
  daily_limit integer NOT NULL DEFAULT 5 CHECK (daily_limit > 0),
  last_reset_key date NOT NULL DEFAULT (CURRENT_DATE)
);

CREATE TABLE IF NOT EXISTS economy_ledger (
  id bigserial PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id),
  idempotency_key text NOT NULL,
  entry_type text NOT NULL,
  energy_delta integer NOT NULL DEFAULT 0,
  coin_delta integer NOT NULL DEFAULT 0,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (player_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS duel_rounds (
  id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id),
  question_id text NOT NULL,
  correct_option_id text NOT NULL,
  issued_at timestamptz NOT NULL,
  deadline_at timestamptz NOT NULL,
  answer_explanation jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS answer_submissions (
  round_id text NOT NULL REFERENCES duel_rounds(id),
  player_id text NOT NULL REFERENCES players(id),
  selected_option_id text NOT NULL,
  score_delta integer NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (round_id, player_id)
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  id text PRIMARY KEY,
  target text NOT NULL,
  digest text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  resend_available_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  locked_until timestamptz,
  verified_at timestamptz
);

CREATE TABLE IF NOT EXISTS avatar_items (
  player_id text NOT NULL REFERENCES players(id),
  item_id text NOT NULL,
  layer text NOT NULL,
  PRIMARY KEY (player_id, item_id)
);

CREATE TABLE IF NOT EXISTS player_avatars (
  player_id text PRIMARY KEY REFERENCES players(id),
  loadout jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox (
  id text PRIMARY KEY,
  player_id text NOT NULL REFERENCES players(id),
  type text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read boolean NOT NULL DEFAULT false
);
