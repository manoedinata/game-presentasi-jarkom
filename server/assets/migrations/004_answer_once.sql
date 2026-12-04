-- Satu kesempatan per soal: jawaban salah juga dicatat (0 poin).
ALTER TABLE answers ADD COLUMN IF NOT EXISTS correct boolean NOT NULL DEFAULT true;
