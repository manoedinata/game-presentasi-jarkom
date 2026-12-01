// Logika game "Cepat-cepatan Mengetik Jawaban". Banyak room; state game di memori, room + soal di storage.js.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { storage } from './storage.js';

const ADMIN_PASS = process.env.ADMIN_PASS || 'admin';
const TEMPLATE_FILE = path.resolve('questions.json'); // soal awal untuk room baru (opsional)
const COUNTDOWN_MS = 3000;
const RESULT_MS = 4000;

// Huruf/angka = kotak isian; karakter lain (spasi, tanda baca) = pemisah tetap.
export const norm = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const mask = s => String(s).toUpperCase().replace(/[A-Z0-9]/g, '_');

export const lanUrls = () => Object.values(os.networkInterfaces()).flat()
  .filter(i => i && i.family === 'IPv4' && !i.internal)
  .map(i => `http://${i.address}:${process.env.PORT || process.env.NITRO_PORT || 3000}`);

const readJson = (f, fallback) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback);
const newRoom = (code, name, questions) => ({
  code, name, questions,
  players: new Map(), // nrp -> { name, nrp, group, online, filled }
  phase: 'lobby', index: -1, results: [], timer: null,
});

const rooms = new Map();
const ready = storage.load()
  .then(list => list.forEach(r => rooms.set(r.code, newRoom(r.code, r.name, r.questions))))
  .catch(e => console.error('Gagal memuat ruangan dari storage:', e.message));

const peers = new Map(); // peer -> { code?, nrp?, admin?, watch? }

const publicPlayers = room => [...room.players.values()];
const currentQ = room => room.questions[room.index];

function snapshot(room) {
  const q = currentQ(room);
  const shown = q && room.phase !== 'countdown';
  return {
    code: room.code,
    name: room.name,
    phase: room.phase,
    index: room.index,
    total: room.questions.length,
    question: shown ? q.q : null,
    mask: shown ? mask(q.a) : null, // jawaban asli tidak pernah dikirim ke peserta
    lastResult: room.phase === 'solved' ? room.results.at(-1) : null,
    results: room.phase === 'finished' ? room.results : null,
    players: publicPlayers(room),
  };
}

const roomList = () => [...rooms.values()].map(r => ({
  code: r.code, name: r.name, phase: r.phase, total: r.questions.length,
  players: r.players.size, online: publicPlayers(r).filter(p => p.online).length,
}));

const send = (peer, type, data = {}) => peer.send(JSON.stringify({ ...data, type }));
const reply = (peer, msg, data) => send(peer, 'reply', { ...data, id: msg.id });
function sendWhere(pred, type, data) {
  const text = JSON.stringify({ ...data, type });
  for (const [p, d] of peers) if (pred(d)) p.send(text);
}
const sendRooms = () => sendWhere(d => d.admin, 'rooms', { rooms: roomList() });

// Peserta menerima 'state', admin yang membuka room menerima 'roomState'.
function broadcast(room) {
  const state = snapshot(room);
  sendWhere(d => d.code === room.code, 'state', { state });
  sendWhere(d => d.admin && d.watch === room.code, 'roomState', { state });
  sendRooms();
}

function startCountdown(room, index) {
  clearTimeout(room.timer);
  room.index = index;
  room.phase = 'countdown';
  for (const p of room.players.values()) p.filled = 0;
  broadcast(room);
  room.timer = setTimeout(() => { room.phase = 'question'; broadcast(room); }, COUNTDOWN_MS);
}

function finishQuestion(room, winner) {
  clearTimeout(room.timer);
  const q = currentQ(room);
  room.results.push({ no: room.index + 1, q: q.q, a: q.a, winner });
  room.phase = 'solved';
  broadcast(room);
  room.timer = setTimeout(() => {
    if (room.index + 1 < room.questions.length) startCountdown(room, room.index + 1);
    else { room.phase = 'finished'; broadcast(room); saveHistory(room); }
  }, RESULT_MS);
}

async function saveHistory(room) {
  try {
    await storage.addResult({ code: room.code, name: room.name, results: room.results });
    sendWhere(d => d.admin && d.watch === room.code, 'history', { code: room.code, history: await storage.listResults(room.code) });
  } catch (e) {
    console.error('Gagal menyimpan riwayat:', e.message);
  }
}

function resetRoom(room, keepPlayers) {
  clearTimeout(room.timer);
  Object.assign(room, { phase: 'lobby', index: -1, results: [] });
  if (!keepPlayers) {
    room.players.clear();
    sendWhere(d => d.code === room.code, 'reset', { clear: true });
    for (const d of peers.values()) if (d.code === room.code) d.code = d.nrp = undefined;
  }
}

function newCode() {
  let code;
  do code = String(Math.floor(1000 + Math.random() * 9000)); while (rooms.has(code));
  return code;
}

const handlers = {
  // ---------- Peserta ----------
  join(peer, d, m) {
    const room = rooms.get(String(m.code || '').trim());
    const name = String(m.name || '').trim().slice(0, 40);
    const nrp = String(m.nrp || '').trim().slice(0, 20);
    const group = String(m.group || '').trim().slice(0, 10);
    if (!room) return reply(peer, m, { ok: false, error: 'Kode ruangan tidak ditemukan.' });
    if (!name || !/^\d+$/.test(nrp) || !group) return reply(peer, m, { ok: false, error: 'Nama, NRP (angka) dan nomor kelompok wajib diisi.' });
    const existing = room.players.get(nrp);
    if (!existing && room.phase !== 'lobby') return reply(peer, m, { ok: false, error: 'Game di ruangan ini sudah dimulai.' });
    room.players.set(nrp, { name, nrp, group, online: true, filled: existing ? existing.filled : 0 });
    Object.assign(d, { code: room.code, nrp });
    reply(peer, m, { ok: true, me: { name, nrp, group } });
    broadcast(room);
  },

  answer(peer, d, m) {
    const room = rooms.get(d.code);
    const p = room?.players.get(d.nrp);
    if (!p || room.phase !== 'question') return;
    const typed = norm(m.text);
    p.filled = typed.length;
    if (typed === norm(currentQ(room).a)) return finishQuestion(room, { name: p.name, nrp: p.nrp, group: p.group });
    sendWhere(x => x.admin && x.watch === room.code, 'progress', { players: publicPlayers(room) });
  },

  // ---------- Admin ----------
  'admin:login'(peer, d, m) {
    if (m.pass !== ADMIN_PASS) return reply(peer, m, { ok: false });
    d.admin = true;
    reply(peer, m, { ok: true, urls: lanUrls(), rooms: roomList() });
  },
};

// Semua handler admin bekerja pada room `m.code`.
const adminHandlers = {
  async 'admin:createRoom'(peer, d, m) {
    const name = String(m.name || '').trim().slice(0, 60) || 'Ruangan';
    const room = newRoom(newCode(), name, readJson(TEMPLATE_FILE, []));
    await storage.save(room);
    rooms.set(room.code, room);
    reply(peer, m, { ok: true, code: room.code });
    sendRooms();
  },
  async 'admin:deleteRoom'(peer, d, m, room) {
    await storage.remove(room.code);
    resetRoom(room, false);
    rooms.delete(room.code);
    sendWhere(x => x.watch === room.code, 'roomDeleted', { code: room.code });
    reply(peer, m, { ok: true });
    sendRooms();
  },
  async 'admin:watch'(peer, d, m, room) {
    d.watch = room.code;
    reply(peer, m, { ok: true, questions: room.questions, history: await storage.listResults(room.code).catch(() => []) });
    send(peer, 'roomState', { state: snapshot(room) });
  },
  async 'admin:saveQuestions'(peer, d, m, room) {
    if (!Array.isArray(m.questions)) return;
    if (room.phase !== 'lobby' && room.phase !== 'finished') return reply(peer, m, { ok: false, error: 'Tidak bisa ubah soal saat game berjalan.' });
    const questions = m.questions
      .map(x => ({ q: String(x?.q || '').trim(), a: String(x?.a || '').trim() }))
      .filter(x => x.q && norm(x.a));
    await storage.save({ ...room, questions });
    room.questions = questions;
    reply(peer, m, { ok: true, questions: room.questions });
    broadcast(room);
  },
  'admin:start'(peer, d, m, room) {
    if (room.phase !== 'lobby' || !room.questions.length) return;
    room.results = [];
    startCountdown(room, 0);
  },
  'admin:skip'(peer, d, m, room) { if (room.phase === 'question') finishQuestion(room, null); },
  'admin:reset'(peer, d, m, room) { resetRoom(room, !!m.keepPlayers); broadcast(room); },
  'admin:kick'(peer, d, m, room) {
    room.players.delete(m.nrp);
    sendWhere(x => x.code === room.code && x.nrp === m.nrp, 'reset', { clear: true });
    broadcast(room);
  },
};

export function onOpen(peer) {
  peers.set(peer, {});
}

export async function onMessage(peer, text) {
  await ready;
  const d = peers.get(peer);
  let m;
  try { m = JSON.parse(text); } catch { return; }
  if (!d || !m || typeof m.type !== 'string') return;
  if (Object.hasOwn(handlers, m.type)) return handlers[m.type](peer, d, m);
  if (!d.admin || !Object.hasOwn(adminHandlers, m.type)) return;
  const room = rooms.get(String(m.code));
  if (!room && m.type !== 'admin:createRoom') return reply(peer, m, { ok: false, error: 'Ruangan tidak ditemukan.' });
  try {
    await adminHandlers[m.type](peer, d, m, room);
  } catch (e) {
    console.error(`${m.type} gagal:`, e.message);
    reply(peer, m, { ok: false, error: 'Gagal menyimpan ke database. Coba lagi.' });
  }
}

export function onClose(peer) {
  const d = peers.get(peer);
  peers.delete(peer);
  // Peserta bisa saja sudah tersambung lagi lewat koneksi lain.
  const room = d?.code && rooms.get(d.code);
  const p = room?.players.get(d.nrp);
  if (p && ![...peers.values()].some(x => x.code === d.code && x.nrp === d.nrp)) { p.online = false; broadcast(room); }
}
