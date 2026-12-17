// Logika game kuis cepat-cepatan mengetik jawaban.
// Semua status game ada di Postgres (Neon) supaya bisa jalan di banyak instance (Vercel):
// tiap instance hanya memegang koneksi WebSocket miliknya dan saling kabar lewat LISTEN/NOTIFY.
import os from 'node:os';
import pg from 'pg';
import { norm, mask, grades } from './answer.js';
import { migrate } from './migrate.js';
import template from '../../questions.json'; // soal awal untuk room baru

// Kode rahasia admin, dimasukkan di kolom "Kode ruangan" (kode ruangan biasa 4 digit, jadi tidak bentrok).
const ADMIN_CODE = '990011';
const DB_URL = process.env.DATABASE_URL;
// LISTEN butuh koneksi langsung, bukan lewat pooler Neon.
const DIRECT_URL = process.env.DATABASE_URL_UNPOOLED || DB_URL?.replace('-pooler.', '.');
const CHANNEL = 'game';

export const lanUrls = () => (process.env.VERCEL ? [] : Object.values(os.networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal)
  .map(i => `http://${i.address}:${process.env.PORT || process.env.NITRO_PORT || 3000}`));

const pool = DB_URL ? new pg.Pool({ connectionString: DB_URL, max: 5 }) : null;
const q = (text, params) => pool.query(text, params).then(r => r.rows);
const notify = evt => q('SELECT pg_notify($1, $2)', [CHANNEL, JSON.stringify(evt)]);

// ---------- Koneksi & sinkronisasi antar-instance ----------
let ready = null;
let listener = null;
export const ensureReady = () => (ready ??= init().catch(e => { ready = null; throw e; }));

async function init() {
  if (!pool) throw new Error('DATABASE_URL belum di-set');
  await migrate(pool);
  await listen();
  setInterval(() => heartbeat().catch(e => console.error('heartbeat gagal:', e.message)), HEARTBEAT_MS);
}

// ---------- Status online ----------
// Tiap instance memperbarui online_at peserta yang tersambung ke instance itu.
// Peserta dianggap online bila online_at < ONLINE_TTL lalu (instance mati = otomatis offline).
const HEARTBEAT_MS = 10_000;
const ONLINE_TTL = '25 seconds';

async function heartbeat() {
  const local = [...peers.values()].filter(d => d.code && d.nrp);
  if (local.length) {
    await q(`UPDATE players SET online_at = now()
      WHERE (room_code, nrp) IN (SELECT * FROM unnest($1::text[], $2::text[]))`, [local.map(d => d.code), local.map(d => d.nrp)]);
  }
  // Muat ulang room yang dipakai; kirim hanya bila status online ada yang berubah.
  for (const [code, old] of cache) {
    if (!usesRoom(code)) { cache.delete(code); continue; }
    const sig = e => e.players.map(p => p.nrp + p.online).join();
    const e = await load(code);
    if (e && sig(e) !== sig(old)) pushRoom(e);
  }
}

async function listen() {
  const c = new pg.Client({ connectionString: DIRECT_URL });
  const lost = e => {
    if (listener !== c) return;
    console.error('Koneksi LISTEN putus:', e?.message);
    listener = null;
    c.end().catch(() => {});
    setTimeout(() => listen().catch(err => lost(err)), 1000);
  };
  c.on('error', lost);
  c.on('end', () => lost(new Error('ended')));
  c.on('notification', n => { try { onNotify(JSON.parse(n.payload)); } catch (e) { console.error(e); } });
  await c.connect();
  await c.query(`LISTEN ${CHANNEL}`);
  listener = c;
  // Notifikasi selama putus bisa terlewat: muat ulang room yang sedang dipakai.
  for (const code of cache.keys()) load(code).then(e => e && pushRoom(e)).catch(() => {});
}

const peers = new Map(); // peer -> { code?, nrp?, admin?, watch? }
const cache = new Map(); // code -> { room, players } untuk room yang punya koneksi di instance ini
const timers = new Map(); // code -> timeout perpindahan fase

const ROOM_COLS = `code, name, game_name, question_seconds, questions, phase, idx, results,
  GREATEST(0, EXTRACT(EPOCH FROM phase_ends_at - now()) * 1000)::int AS ms_left`;

async function load(code) {
  const [room] = await q(`SELECT ${ROOM_COLS} FROM rooms WHERE code = $1`, [code]);
  if (!room) { cache.delete(code); clearTimeout(timers.get(code)); return null; }
  const players = await q(`SELECT nrp, name, grp AS "group", coalesce(online_at > now() - interval '${ONLINE_TTL}', false) AS online
    FROM players WHERE room_code = $1 ORDER BY joined_at`, [code]);
  // Jawaban benar soal yang sedang berjalan / baru selesai, dan leaderboard akhir.
  const answers = ['question', 'solved'].includes(room.phase)
    ? await q('SELECT nrp, points, correct FROM answers WHERE room_code = $1 AND idx = $2', [code, room.idx]) : [];
  // Klasemen berjalan (untuk layar presentasi); top-3 diambil darinya saat game selesai.
  const board = room.phase === 'lobby' ? null : await leaderboard(code, 10);
  const entry = { room, players, answers, board };
  cache.set(code, entry);
  schedule(room);
  return entry;
}

// Top-3 individu (total poin) dan top-3 kelompok (jumlah poin anggotanya).
async function leaderboard(code, limit = 3) {
  const join = 'FROM answers a JOIN players p ON p.room_code = a.room_code AND p.nrp = a.nrp WHERE a.room_code = $1';
  const [individuals, groups] = await Promise.all([
    q(`SELECT p.name, p.nrp, p.grp AS "group", sum(a.points)::int AS score, count(*) FILTER (WHERE a.correct)::int AS correct
      ${join} GROUP BY p.nrp, p.name, p.grp ORDER BY score DESC, sum(a.ms) LIMIT $2`, [code, limit]),
    q(`SELECT p.grp AS "group", sum(a.points)::int AS score, count(DISTINCT p.nrp)::int AS members
      ${join} GROUP BY p.grp ORDER BY score DESC LIMIT $2`, [code, limit]),
  ]);
  return { individuals, groups };
}

// Semua peserta + nilai rekap (peserta tanpa jawaban ikut, poin 0), urut seperti leaderboard.
const scores = async code => grades(await q(`SELECT p.nrp, p.name, p.grp AS "group", coalesce(sum(a.points), 0)::int AS score
  FROM players p LEFT JOIN answers a ON a.room_code = p.room_code AND a.nrp = p.nrp
  WHERE p.room_code = $1 GROUP BY p.nrp, p.name, p.grp
  ORDER BY score DESC, coalesce(sum(a.ms), 2147483647), p.name`, [code]));

const usesRoom = code => [...peers.values()].some(d => d.code === code || d.watch === code);

function snapshot({ room, players, answers, board }) {
  const q = room.questions[room.idx];
  const shown = q && room.phase !== 'countdown';
  return {
    code: room.code,
    name: room.name,
    gameName: room.game_name,
    phase: room.phase,
    index: room.idx,
    total: room.questions.length,
    question: shown ? q.q : null,
    mask: shown ? mask(q.a) : null, // jawaban asli tidak pernah dikirim ke peserta
    questionSeconds: room.question_seconds,
    msLeft: room.phase === 'question' ? room.ms_left : null,
    // Peserta yang sudah menjawab soal ini; benar/salah & poin baru dibuka setelah soal selesai.
    answered: room.phase === 'question' ? answers.map(a => ({ nrp: a.nrp })) : answers,
    lastResult: room.phase === 'solved' ? room.results.at(-1) : null,
    results: room.phase === 'finished' ? room.results : null,
    leaderboard: room.phase === 'finished' ? { individuals: board.individuals.slice(0, 3), groups: board.groups.slice(0, 3) } : null,
    standings: board,
    players,
  };
}

const send = (peer, type, data = {}) => peer.send(JSON.stringify({ ...data, type }));
const reply = (peer, msg, data) => send(peer, 'reply', { ...data, id: msg.id });
function sendWhere(pred, type, data) {
  const text = JSON.stringify({ ...data, type });
  for (const [p, d] of peers) if (pred(d)) p.send(text);
}

// Peserta menerima 'state', admin yang membuka room menerima 'roomState'.
function pushRoom(entry) {
  const state = snapshot(entry);
  sendWhere(d => d.code === entry.room.code, 'state', { state });
  sendWhere(d => d.admin && d.watch === entry.room.code, 'roomState', { state });
}

const roomList = () => q(`SELECT r.code, r.name, r.game_name AS "gameName", r.phase, jsonb_array_length(r.questions) AS total, count(p.nrp)::int AS players,
    count(p.nrp) FILTER (WHERE p.online_at > now() - interval '${ONLINE_TTL}')::int AS online
  FROM rooms r LEFT JOIN players p ON p.room_code = r.code GROUP BY r.code ORDER BY r.created_at`);
const history = code => q(`SELECT id, room_name, results, leaderboard, scores, finished_at FROM game_results
  WHERE room_code = $1 ORDER BY finished_at DESC LIMIT 50`, [code]);

let roomsTimer = null;
function refreshRoomList() {
  if (roomsTimer || ![...peers.values()].some(d => d.admin)) return;
  roomsTimer = setTimeout(async () => {
    roomsTimer = null;
    try { sendWhere(d => d.admin, 'rooms', { rooms: await roomList() }); } catch (e) { console.error(e.message); }
  }, 200);
}

async function onNotify(evt) {
  const { t, code } = evt;
  if (t === 'room') {
    if (usesRoom(code)) { const e = await load(code); if (e) pushRoom(e); } else cache.delete(code);
    refreshRoomList();
  } else if (t === 'progress') {
    sendWhere(d => d.admin && d.watch === code, 'progress', { nrp: evt.nrp, filled: evt.filled });
  } else if (t === 'reset') {
    for (const [p, d] of peers) {
      if (d.code !== code || (evt.nrp && d.nrp !== evt.nrp)) continue;
      send(p, 'reset', { clear: true });
      d.code = d.nrp = undefined;
    }
  } else if (t === 'deleted') {
    onNotify({ t: 'reset', code });
    sendWhere(d => d.watch === code, 'roomDeleted', { code });
    cache.delete(code);
    clearTimeout(timers.get(code));
    refreshRoomList();
  } else if (t === 'rooms') {
    refreshRoomList();
  } else if (t === 'history') {
    if ([...peers.values()].some(d => d.admin && d.watch === code)) {
      sendWhere(d => d.admin && d.watch === code, 'history', { code, history: await history(code) });
    }
  }
}

// ---------- Perpindahan fase berbasis waktu ----------
// Alur: countdown (3 dtk) -> question (question_seconds) -> solved (top-3, 6 dtk) -> soal berikutnya / finished.
// Semua instance yang memegang room menjadwalkan advance(); UPDATE bersyarat memastikan hanya satu yang berhasil.
function schedule(room) {
  clearTimeout(timers.get(room.code));
  if (!['countdown', 'question', 'solved'].includes(room.phase)) return;
  timers.set(room.code, setTimeout(() => advance(room.code).catch(e => console.error('advance gagal:', e.message)), room.ms_left + 50));
}

const HAS_NEXT = 'idx + 1 < jsonb_array_length(questions)';

async function advance(code) {
  const due = 'code = $1 AND phase_ends_at <= now()';
  let rows = await q(`UPDATE rooms SET phase = 'question', phase_ends_at = now() + make_interval(secs => question_seconds)
    WHERE ${due} AND phase = 'countdown' RETURNING phase`, [code]);
  if (!rows.length) {
    // Soal selesai: simpan top-3 tercepat dan jumlah yang benar ke results.
    rows = await q(`UPDATE rooms SET phase = 'solved', phase_ends_at = now() + interval '6 seconds',
        results = results || jsonb_build_array(jsonb_build_object(
          'no', idx + 1, 'q', questions -> idx ->> 'q', 'a', questions -> idx ->> 'a',
          'correct', (SELECT count(*) FROM answers a WHERE a.room_code = rooms.code AND a.idx = rooms.idx AND a.correct),
          'answered', (SELECT count(*) FROM answers a WHERE a.room_code = rooms.code AND a.idx = rooms.idx),
          'players', (SELECT count(*) FROM players p WHERE p.room_code = rooms.code),
          'top', (SELECT coalesce(jsonb_agg(t ORDER BY t.ms), '[]') FROM (
            SELECT p.name, p.nrp, p.grp AS "group", a.ms, a.points
            FROM answers a JOIN players p ON p.room_code = a.room_code AND p.nrp = a.nrp
            WHERE a.room_code = rooms.code AND a.idx = rooms.idx AND a.correct ORDER BY a.ms LIMIT 3) t)))
      WHERE ${due} AND phase = 'question' RETURNING phase`, [code]);
  }
  if (!rows.length) {
    rows = await q(`UPDATE rooms SET
        phase = CASE WHEN ${HAS_NEXT} THEN 'countdown' ELSE 'finished' END,
        idx = CASE WHEN ${HAS_NEXT} THEN idx + 1 ELSE idx END,
        phase_ends_at = CASE WHEN ${HAS_NEXT} THEN now() + interval '3 seconds' END
      WHERE ${due} AND phase = 'solved' RETURNING code, name, phase, results`, [code]);
  }
  if (!rows.length) { if (usesRoom(code)) await load(code); return; } // instance lain sudah memindahkan / belum waktunya
  const r = rows[0];
  if (r.phase === 'finished') {
    await q('INSERT INTO game_results (room_code, room_name, results, leaderboard, scores) VALUES ($1, $2, $3, $4, $5)',
      [r.code, r.name, JSON.stringify(r.results), JSON.stringify(await leaderboard(code)), JSON.stringify(await scores(code))]);
    await notify({ t: 'history', code });
  }
  await notify({ t: 'room', code });
}

// Akhiri soal sekarang (waktu dipotong), lalu pindah ke tampilan top-3.
async function endQuestion(code, idx) {
  const rows = await q(`UPDATE rooms SET phase_ends_at = now() WHERE code = $1 AND phase = 'question'
    ${idx === undefined ? '' : 'AND idx = $2'} RETURNING code`, idx === undefined ? [code] : [code, idx]);
  if (rows.length) await advance(code);
  return rows.length > 0;
}

// ---------- Handler pesan ----------
const clean = (v, max) => String(v || '').trim().slice(0, max);

const handlers = {
  // Peserta, langkah 1: cek kode ruangan sebelum isi identitas.
  async checkRoom(peer, d, m) {
    const code = clean(m.code, 10);
    const [room] = /^\d{4}$/.test(code) ? await q('SELECT code, game_name, phase FROM rooms WHERE code = $1', [code]) : [];
    if (!room) return reply(peer, m, { ok: false, error: 'Kode ruangan tidak ditemukan.' });
    reply(peer, m, { ok: true, code, gameName: room.game_name, started: room.phase !== 'lobby' });
  },

  // Peserta, langkah 2: masuk dengan identitas.
  async join(peer, d, m) {
    const code = String(m.code || '').trim();
    const name = String(m.name || '').trim().slice(0, 40);
    const nrp = String(m.nrp || '').trim().slice(0, 20);
    const group = String(m.group || '').trim().slice(0, 10);
    if (!name || !/^\d+$/.test(nrp) || !group) return reply(peer, m, { ok: false, error: 'Nama, NRP (angka) dan nomor kelompok wajib diisi.' });
    const entry = /^\d{4}$/.test(code) && await load(code);
    if (!entry) return reply(peer, m, { ok: false, noRoom: true, error: 'Kode ruangan tidak ditemukan.' });
    const existing = entry.players.some(p => p.nrp === nrp);
    if (!existing && entry.room.phase !== 'lobby') return reply(peer, m, { ok: false, error: 'Game di ruangan ini sudah dimulai.' });
    await q(`INSERT INTO players (room_code, nrp, name, grp, online_at) VALUES ($1, $2, $3, $4, now())
      ON CONFLICT (room_code, nrp) DO UPDATE SET name = EXCLUDED.name, grp = EXCLUDED.grp, online_at = now()`, [code, nrp, name, group]);
    Object.assign(d, { code, nrp });
    reply(peer, m, { ok: true, me: { name, nrp, group } });
    send(peer, 'state', { state: snapshot(entry) });
    await notify({ t: 'room', code });
  },

  // Peserta keluar: di lobby dihapus dari daftar, saat game berjalan hanya jadi offline (bisa masuk lagi).
  async leave(peer, d) {
    const { code, nrp } = d;
    if (!code) return;
    d.code = d.nrp = undefined;
    await q(`DELETE FROM players p USING rooms r
      WHERE p.room_code = $1 AND p.nrp = $2 AND r.code = p.room_code AND r.phase = 'lobby'`, [code, nrp]);
    await q('UPDATE players SET online_at = NULL WHERE room_code = $1 AND nrp = $2', [code, nrp]);
    await notify({ t: 'room', code });
  },

  // Progress ketik untuk admin, dibatasi maks ~3x/detik per peserta.
  async answer(peer, d, m) {
    if (!d.code) return;
    d.filled = norm(m.text).length;
    d.progressTimer ??= setTimeout(() => {
      d.progressTimer = null;
      if (d.code) notify({ t: 'progress', code: d.code, nrp: d.nrp, filled: d.filled }).catch(() => {});
    }, 300);
  },

  // Kirim jawaban: satu kesempatan per soal, benar atau salah tetap tercatat.
  async submit(peer, d, m) {
    const entry = cache.get(d.code);
    const room = entry?.room;
    const q0 = room?.questions[room.idx];
    if (!q0 || room.phase !== 'question' || !entry.players.some(p => p.nrp === d.nrp)) return;
    const typed = norm(m.text);
    if (typed.length !== norm(q0.a).length) return; // semua kotak harus terisi
    const correct = typed === norm(q0.a);
    // Poin jawaban benar: 1000 (langsung) turun linear sampai 500 (detik terakhir); salah 0.
    const saved = await q(`INSERT INTO answers (room_code, idx, nrp, ms, points, correct)
      SELECT code, idx, $2, t.ms,
        CASE WHEN $4 THEN GREATEST(500, round(1000 - 500.0 * t.ms / (question_seconds * 1000)))::int ELSE 0 END, $4
      FROM rooms, LATERAL (SELECT GREATEST(0, EXTRACT(EPOCH FROM now() - (phase_ends_at - make_interval(secs => question_seconds))) * 1000)::int AS ms) t
      WHERE code = $1 AND phase = 'question' AND idx = $3 AND now() < phase_ends_at
      ON CONFLICT DO NOTHING RETURNING ms`, [room.code, d.nrp, room.idx, correct]);
    if (!saved.length) return;
    // Semua peserta yang online sudah menjawab -> soal langsung selesai.
    const [{ remaining }] = await q(`SELECT count(*)::int AS remaining FROM players p
      WHERE p.room_code = $1 AND p.online_at > now() - interval '${ONLINE_TTL}'
        AND NOT EXISTS (SELECT 1 FROM answers a WHERE a.room_code = p.room_code AND a.nrp = p.nrp AND a.idx = $2)`,
      [room.code, room.idx]);
    if (remaining === 0 && await endQuestion(room.code, room.idx)) return;
    await notify({ t: 'room', code: room.code });
  },

  // Admin
  async 'admin:login'(peer, d, m) {
    if (String(m.pass) !== ADMIN_CODE) return reply(peer, m, { ok: false });
    d.admin = true;
    reply(peer, m, { ok: true, urls: lanUrls(), rooms: await roomList() });
  },
};

const adminHandlers = {
  async 'admin:createRoom'(peer, d, m) {
    const name = clean(m.name, 60) || 'Ruangan';
    const gameName = clean(m.gameName, 80);
    if (!gameName) return reply(peer, m, { ok: false, error: 'Nama game wajib diisi.' });
    for (let i = 0; i < 10; i++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      const rows = await q(`INSERT INTO rooms (code, name, game_name, questions) VALUES ($1, $2, $3, $4)
        ON CONFLICT (code) DO NOTHING RETURNING code`, [code, name, gameName, JSON.stringify(template)]);
      if (rows.length) { await notify({ t: 'rooms' }); return reply(peer, m, { ok: true, code }); }
    }
    reply(peer, m, { ok: false, error: 'Gagal membuat kode ruangan unik.' });
  },
  async 'admin:updateRoom'(peer, d, m, code) {
    const name = clean(m.name, 60);
    const gameName = clean(m.gameName, 80);
    const seconds = Math.round(Number(m.questionSeconds));
    if (!name || !gameName) return reply(peer, m, { ok: false, error: 'Nama ruangan dan nama game wajib diisi.' });
    if (!(seconds >= 5 && seconds <= 300)) return reply(peer, m, { ok: false, error: 'Waktu per soal harus 5–300 detik.' });
    const rows = await q('UPDATE rooms SET name = $2, game_name = $3, question_seconds = $4 WHERE code = $1 RETURNING code',
      [code, name, gameName, seconds]);
    if (!rows.length) return reply(peer, m, { ok: false, error: 'Ruangan tidak ditemukan.' });
    reply(peer, m, { ok: true });
    await notify({ t: 'room', code });
  },
  async 'admin:deleteRoom'(peer, d, m, code) {
    await q('DELETE FROM rooms WHERE code = $1', [code]);
    await notify({ t: 'deleted', code });
    reply(peer, m, { ok: true });
  },
  async 'admin:watch'(peer, d, m, code) {
    const entry = await load(code);
    if (!entry) return reply(peer, m, { ok: false, error: 'Ruangan tidak ditemukan.' });
    d.watch = code;
    reply(peer, m, { ok: true, questions: entry.room.questions, history: await history(code) });
    send(peer, 'roomState', { state: snapshot(entry) });
  },
  async 'admin:saveQuestions'(peer, d, m, code) {
    if (!Array.isArray(m.questions)) return reply(peer, m, { ok: false, error: 'Data soal tidak valid.' });
    const questions = m.questions
      .map(x => ({ q: String(x?.q || '').trim(), a: String(x?.a || '').trim() }))
      .filter(x => x.q && norm(x.a));
    const rows = await q(`UPDATE rooms SET questions = $2 WHERE code = $1 AND phase IN ('lobby', 'finished') RETURNING code`,
      [code, JSON.stringify(questions)]);
    if (!rows.length) return reply(peer, m, { ok: false, error: 'Tidak bisa ubah soal saat game berjalan.' });
    reply(peer, m, { ok: true, questions });
    await notify({ t: 'room', code });
  },
  async 'admin:start'(peer, d, m, code) {
    await q(`DELETE FROM answers a USING rooms r WHERE a.room_code = $1 AND r.code = $1 AND r.phase = 'lobby'`, [code]);
    const rows = await q(`UPDATE rooms SET phase = 'countdown', idx = 0, results = '[]', phase_ends_at = now() + interval '3 seconds'
      WHERE code = $1 AND phase = 'lobby' AND jsonb_array_length(questions) > 0 RETURNING code`, [code]);
    if (rows.length) await notify({ t: 'room', code });
    reply(peer, m, { ok: rows.length > 0 });
  },
  // Akhiri soal sebelum waktunya (jawaban yang sudah masuk tetap dihitung).
  async 'admin:skip'(peer, d, m, code) {
    reply(peer, m, { ok: await endQuestion(code) });
  },
  async 'admin:reset'(peer, d, m, code) {
    await q(`UPDATE rooms SET phase = 'lobby', idx = -1, results = '[]', phase_ends_at = NULL WHERE code = $1`, [code]);
    await q('DELETE FROM answers WHERE room_code = $1', [code]);
    if (!m.keepPlayers) {
      await q('DELETE FROM players WHERE room_code = $1', [code]);
      await notify({ t: 'reset', code });
    }
    await notify({ t: 'room', code });
    reply(peer, m, { ok: true });
  },
  async 'admin:scores'(peer, d, m, code) {
    reply(peer, m, { ok: true, rows: await scores(code) });
  },
  async 'admin:kick'(peer, d, m, code) {
    await q('DELETE FROM players WHERE room_code = $1 AND nrp = $2', [code, String(m.nrp)]);
    await notify({ t: 'reset', code, nrp: String(m.nrp) });
    await notify({ t: 'room', code });
    reply(peer, m, { ok: true });
  },
};

export function onOpen(peer) {
  peers.set(peer, {});
}

export async function onMessage(peer, text) {
  let m;
  try { m = JSON.parse(text); } catch { return; }
  const d = peers.get(peer);
  if (!d || !m || typeof m.type !== 'string') return;
  const h = Object.hasOwn(handlers, m.type) ? handlers[m.type]
    : d.admin && Object.hasOwn(adminHandlers, m.type) ? adminHandlers[m.type] : null;
  if (!h) return;
  try {
    await ensureReady();
    await h(peer, d, m, String(m.code ?? ''));
  } catch (e) {
    console.error(`${m.type} gagal:`, e.message);
    reply(peer, m, { ok: false, error: 'Terjadi kesalahan server / database. Coba lagi.' });
  }
}

export async function onClose(peer) {
  const d = peers.get(peer);
  clearTimeout(d?.progressTimer);
  peers.delete(peer);
  // Langsung tandai offline, kecuali peserta yang sama masih tersambung lewat koneksi lain di instance ini.
  if (!d?.code || !d.nrp || [...peers.values()].some(x => x.code === d.code && x.nrp === d.nrp)) return;
  try {
    await ensureReady();
    await q('UPDATE players SET online_at = NULL WHERE room_code = $1 AND nrp = $2', [d.code, d.nrp]);
    await notify({ t: 'room', code: d.code });
  } catch (e) {
    console.error('gagal menandai offline:', e.message);
  }
}
