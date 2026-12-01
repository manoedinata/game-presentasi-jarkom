-- Semua peserta boleh menjawab sampai waktu habis; jawaban benar dicatat dengan waktu & poin.
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS question_seconds int NOT NULL DEFAULT 30;

CREATE TABLE IF NOT EXISTS answers (
  room_code text NOT NULL,
  idx int NOT NULL,
  nrp text NOT NULL,
  ms int NOT NULL, -- waktu menjawab sejak soal tampil
  points int NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_code, idx, nrp),
  FOREIGN KEY (room_code, nrp) REFERENCES players (room_code, nrp) ON DELETE CASCADE
);

ALTER TABLE game_results ADD COLUMN IF NOT EXISTS leaderboard jsonb;
