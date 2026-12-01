// Penyimpanan room + soal + riwayat hasil game: Neon Postgres bila DATABASE_URL ada, selain itu file JSON lokal.
import fs from 'node:fs';
import path from 'node:path';
import { neon } from '@neondatabase/serverless';

function neonStorage(url) {
  const sql = neon(url);
  const ready = sql`CREATE TABLE IF NOT EXISTS rooms (
    code text PRIMARY KEY,
    name text NOT NULL,
    questions jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now()
  )`.then(() => sql`CREATE TABLE IF NOT EXISTS game_results (
    id serial PRIMARY KEY,
    room_code text NOT NULL,
    room_name text NOT NULL,
    results jsonb NOT NULL,
    finished_at timestamptz NOT NULL DEFAULT now()
  )`).then(() => sql`CREATE INDEX IF NOT EXISTS game_results_room ON game_results (room_code, finished_at DESC)`);
  return {
    async load() {
      await ready;
      return sql`SELECT code, name, questions FROM rooms ORDER BY created_at`;
    },
    async save({ code, name, questions }) {
      await ready;
      await sql`INSERT INTO rooms (code, name, questions) VALUES (${code}, ${name}, ${JSON.stringify(questions)})
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, questions = EXCLUDED.questions`;
    },
    async remove(code) {
      await ready;
      await sql`DELETE FROM rooms WHERE code = ${code}`;
    },
    async addResult({ code, name, results }) {
      await ready;
      await sql`INSERT INTO game_results (room_code, room_name, results) VALUES (${code}, ${name}, ${JSON.stringify(results)})`;
    },
    async listResults(code) {
      await ready;
      return sql`SELECT id, room_name, results, finished_at FROM game_results WHERE room_code = ${code} ORDER BY finished_at DESC LIMIT 50`;
    },
  };
}

function fileStorage(file) {
  const read = (f = file, empty = {}) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : empty);
  const write = (data, f = file) => fs.writeFileSync(f, JSON.stringify(data, null, 2));
  const historyFile = file.replace(/\.json$/, '') + '-history.json';
  return {
    async load() { return Object.entries(read()).map(([code, r]) => ({ code, ...r })); },
    async save({ code, name, questions }) { write({ ...read(), [code]: { name, questions } }); },
    async remove(code) { const d = read(); delete d[code]; write(d); },
    async addResult({ code, name, results }) {
      const h = read(historyFile, []);
      h.push({ id: h.length + 1, room_code: code, room_name: name, results, finished_at: new Date().toISOString() });
      write(h, historyFile);
    },
    async listResults(code) {
      return read(historyFile, []).filter(r => r.room_code === code).reverse().slice(0, 50);
    },
  };
}

export const storage = process.env.DATABASE_URL
  ? neonStorage(process.env.DATABASE_URL)
  : fileStorage(path.resolve(process.env.ROOMS_FILE || 'rooms.json'));
