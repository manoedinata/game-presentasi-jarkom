-- Skema awal. Ditulis idempoten (IF NOT EXISTS) agar aman dipakai sebagai baseline
-- untuk database yang tabelnya sudah dibuat versi lama aplikasi.
CREATE TABLE IF NOT EXISTS rooms (
  code text PRIMARY KEY,
  name text NOT NULL,
  questions jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS phase text NOT NULL DEFAULT 'lobby',
  ADD COLUMN IF NOT EXISTS idx int NOT NULL DEFAULT -1,
  ADD COLUMN IF NOT EXISTS phase_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS results jsonb NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS players (
  room_code text NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  nrp text NOT NULL,
  name text NOT NULL,
  grp text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_code, nrp)
);
ALTER TABLE players ADD COLUMN IF NOT EXISTS online_at timestamptz;

CREATE TABLE IF NOT EXISTS game_results (
  id serial PRIMARY KEY,
  room_code text NOT NULL,
  room_name text NOT NULL,
  results jsonb NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS game_results_room ON game_results (room_code, finished_at DESC);
