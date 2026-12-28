ALTER TABLE players
  ADD COLUMN IF NOT EXISTS xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 1 CHECK (level > 0),
  ADD COLUMN IF NOT EXISTS wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  ADD COLUMN IF NOT EXISTS losses integer NOT NULL DEFAULT 0 CHECK (losses >= 0);

ALTER TABLE players
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS players_email_unique_idx
  ON players (lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS game_matches (
  id text PRIMARY KEY,
  creator_id text NOT NULL REFERENCES players(id),
  invited_player_id text REFERENCES players(id),
  mode text NOT NULL CHECK (mode IN ('ranked', 'practice', 'friend')),
  category_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('waiting', 'active', 'completed', 'cancelled')),
  round_number integer NOT NULL DEFAULT 0 CHECK (round_number >= 0),
  total_rounds integer NOT NULL DEFAULT 5 CHECK (total_rounds > 0),
  invite_code text UNIQUE,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

CREATE TABLE IF NOT EXISTS match_participants (
  match_id text NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  player_id text NOT NULL REFERENCES players(id),
  request_key text NOT NULL,
  score integer NOT NULL DEFAULT 0 CHECK (score >= 0),
  PRIMARY KEY (match_id, player_id),
  UNIQUE (player_id, request_key)
);

CREATE TABLE IF NOT EXISTS match_actions (
  player_id text NOT NULL REFERENCES players(id),
  idempotency_key text NOT NULL,
  match_id text NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS match_reactions (
  player_id text NOT NULL REFERENCES players(id),
  idempotency_key text NOT NULL,
  match_id text NOT NULL REFERENCES game_matches(id) ON DELETE CASCADE,
  reaction text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, idempotency_key)
);

ALTER TABLE duel_rounds
  ADD COLUMN IF NOT EXISTS match_id text REFERENCES game_matches(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS round_number integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS category_id text NOT NULL DEFAULT 'science',
  ADD COLUMN IF NOT EXISTS used_lifelines jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS closed_at timestamptz;

CREATE INDEX IF NOT EXISTS game_matches_queue_idx
  ON game_matches (mode, status, created_at)
  WHERE status = 'waiting';

CREATE INDEX IF NOT EXISTS match_participants_player_idx
  ON match_participants (player_id, match_id);

CREATE INDEX IF NOT EXISTS duel_rounds_match_idx
  ON duel_rounds (match_id, round_number, player_id);
