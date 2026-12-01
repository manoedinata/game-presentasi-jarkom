// Self-check end-to-end: jalankan `npm run build` dulu, dan sediakan Postgres kosong untuk tes:
//   docker run -d --name game-pg-test -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17-alpine
// Dua instance server berbagi satu database (meniru banyak instance di Vercel).
// Room 1: Budi (instance 2) benar duluan, soal lain dilewati admin (instance 1). Room 2 tidak terpengaruh.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import pg from 'pg';
import { norm, mask } from './server/utils/answer.js';

assert.strictEqual(norm('Domain Name-System!'), 'DOMAINNAMESYSTEM');
assert.strictEqual(mask('Ab c-1'), '__ _-_');

const DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:test@localhost:55432/postgres';
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
await db.query('DROP TABLE IF EXISTS players, game_results, rooms, schema_migrations');

const servers = [3998, 3999].map(PORT => spawn('node', ['.output/server/index.mjs'],
  { env: { ...process.env, DATABASE_URL, DATABASE_URL_UNPOOLED: '', PORT }, stdio: 'inherit' }));
const done = code => { servers.forEach(s => s.kill()); process.exit(code); };
setTimeout(() => { console.error('timeout'); done(1); }, 60000);

function client(port) {
  const ws = new WebSocket(`ws://localhost:${port}/_ws`);
  const c = { ws, seq: 0, waiters: [], pending: new Map() };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'reply') c.pending.get(m.id)?.(m);
    const st = m.type === 'state' || m.type === 'roomState' ? m.state : null;
    if (st) c.waiters = c.waiters.filter(w => !(w.phase === st.phase && (w.resolve(st), true)));
  };
  c.send = (type, data = {}) => ws.send(JSON.stringify({ ...data, type }));
  c.req = (type, data = {}) => new Promise(r => { const id = ++c.seq; c.pending.set(id, r); c.send(type, { ...data, id }); });
  c.wait = phase => new Promise(resolve => c.waiters.push({ phase, resolve }));
  return new Promise((r, j) => { ws.onopen = () => r(c); ws.onerror = j; });
}
async function connectRetry(port) {
  for (let i = 0; i < 50; i++) { try { return await client(port); } catch { await new Promise(r => setTimeout(r, 200)); } }
  throw new Error(`server ${port} tidak jalan`);
}

try {
  const admin = await connectRetry(3998);
  await connectRetry(3999);
  const A = await client(3998), B = await client(3999), C = await client(3999);
  assert.strictEqual((await admin.req('admin:login', { pass: 'x' })).ok, false);
  assert.ok((await admin.req('admin:login', { pass: '990011' })).ok);
  assert.strictEqual((await admin.req('admin:createRoom', { name: 'Tanpa game' })).ok, false);
  const { code } = await admin.req('admin:createRoom', { name: 'Kelas A', gameName: 'Kuis A' });
  const { code: code2 } = await admin.req('admin:createRoom', { name: 'Kelas B', gameName: 'Kuis B' });
  assert.strictEqual((await A.req('checkRoom', { code: '0000' })).ok, false);
  const chk = await A.req('checkRoom', { code });
  assert.ok(chk.ok && chk.gameName === 'Kuis A' && !chk.started);
  assert.ok((await admin.req('admin:updateRoom', { code, name: 'Kelas A', gameName: 'Kuis Jarkom' })).ok);
  assert.strictEqual((await A.req('checkRoom', { code })).gameName, 'Kuis Jarkom');
  assert.notStrictEqual(code, code2);
  const { questions: qs } = await admin.req('admin:watch', { code });
  assert.ok(qs.length >= 2, 'room baru memakai questions.json sebagai template');
  assert.strictEqual((await A.req('join', { code: '0000', name: 'A', nrp: '1', group: '1' })).ok, false);
  assert.ok((await A.req('join', { code, name: 'Ani', nrp: '5025211001', group: '3' })).ok);
  assert.ok((await B.req('join', { code, name: 'Budi', nrp: '5025211002', group: '4' })).ok);
  assert.ok((await C.req('join', { code: code2, name: 'Cici', nrp: '5025211003', group: '1' })).ok);
  C.waiters.push({ phase: 'countdown', resolve: () => assert.fail('room 2 ikut mulai') });
  B.send('admin:start', { code }); // bukan admin: harus diabaikan
  await new Promise(r => setTimeout(r, 300));
  admin.send('admin:start', { code });
  const q1 = await B.wait('question'); // lintas instance: admin di 3998, Budi di 3999
  assert.strictEqual(q1.mask, mask(qs[0].a));
  assert.strictEqual(q1.players.length, 2);
  assert.strictEqual(q1.gameName, 'Kuis Jarkom');
  const solvedP = A.wait('solved');
  A.send('answer', { text: 'DOMAIN NAME SYSTEX' });
  A.send('answer', { text: qs[0].a }); // Ani dan Budi benar hampir bersamaan: tepat satu pemenang
  B.send('answer', { text: qs[0].a.toLowerCase() });
  const solved = await solvedP;
  assert.ok(['Ani', 'Budi'].includes(solved.lastResult.winner.name));
  for (let i = 1; i < qs.length; i++) { await B.wait('question'); admin.send('admin:skip', { code }); }
  const fin = await B.wait('finished');
  assert.strictEqual(fin.results.length, qs.length);
  assert.strictEqual(fin.results[0].winner.name, solved.lastResult.winner.name);
  assert.strictEqual(fin.results[1].winner, null);
  await new Promise(r => setTimeout(r, 300)); // riwayat disimpan async
  const { history } = await admin.req('admin:watch', { code });
  assert.strictEqual(history.length, 1);
  assert.ok(fin.players.every(p => p.online), 'semua peserta online');
  // Budi putus -> admin (instance lain) melihat Budi offline.
  B.ws.close();
  let st;
  do st = await admin.wait('finished'); while (st.players.find(p => p.nrp === '5025211002').online);
  assert.strictEqual(st.players.find(p => p.nrp === '5025211002').online, false);
  assert.strictEqual(st.players.find(p => p.nrp === '5025211001').online, true);
  await admin.req('admin:deleteRoom', { code: code2 });
  assert.strictEqual((await A.req('join', { code: code2, name: 'X', nrp: '9', group: '1' })).ok, false);
  const { rows } = await db.query('SELECT id FROM schema_migrations ORDER BY id');
  assert.deepStrictEqual(rows.map(r => r.id), ['001_init.sql', '002_room_game_name.sql']);
  // Batas tebakan kode admin: setelah 10 gagal, kode benar pun ditolak sementara.
  const brute = await client(3999);
  for (let i = 0; i < 10; i++) assert.strictEqual((await brute.req('admin:login', { pass: String(100000 + i) })).ok, false);
  const locked = await brute.req('admin:login', { pass: '990011' });
  assert.ok(!locked.ok && /Terlalu banyak/.test(locked.error));
  await db.end();
  console.log('OK');
  done(0);
} catch (e) { console.error(e); done(1); }
