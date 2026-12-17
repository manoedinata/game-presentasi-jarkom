-- Nilai semua peserta saat game selesai, supaya rekap tiap riwayat bisa diunduh walau jawaban sudah direset.
ALTER TABLE game_results ADD COLUMN IF NOT EXISTS scores jsonb;
