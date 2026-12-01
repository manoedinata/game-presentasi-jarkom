-- Nama game per ruangan, tampil di halaman pemain. Ruangan lama memakai nama ruangannya.
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS game_name text;
UPDATE rooms SET game_name = name WHERE game_name IS NULL;
ALTER TABLE rooms ALTER COLUMN game_name SET NOT NULL;
