// Self-check end-to-end: jalankan `npm run build` dulu, dan sediakan Postgres kosong untuk tes:
//   docker run -d --name game-pg-test -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17-alpine
// Dua instance server berbagi satu database (meniru banyak instance di Vercel).
// Room 1: Budi (instance 2) benar duluan, soal lain dilewati admin (instance 1). Room 2 tidak terpengaruh.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import pg from 'pg';
import { norm, mask, grades } from './server/utils/answer.js';

assert.strictEqual(norm('Domain Name-System!'), 'DOMAINNAMESYSTEM');
assert.strictEqual(mask('Ab c-1'), '__ _-_');
assert.deepStrictEqual(grades([5, 4, 3, 2000, 1000, 0].map(score => ({ score }))).map(r => r.nilai), [100, 100, 100, 95, 93, 90]);

const DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://postgres:test@localhost:55432/postgres';
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
await db.query('DROP TABLE IF EXISTS answers, players, game_results, rooms, schema_migrations');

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
  assert.ok((await admin.req('admin:updateRoom', { code, name: 'Kelas A', gameName: 'Kuis Jarkom', questionSeconds: 20 })).ok);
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
  // Satu kesempatan per soal; soal selesai lebih cepat karena semua yang online sudah menjawab.
  const solvedP = A.wait('solved');
  A.send('answer', { text: 'DOMAIN' }); // progress ketik saja, bukan jawaban
  A.send('submit', { text: 'DOMAIN' }); // kotak belum penuh: diabaikan
  A.send('submit', { text: qs[0].a });
  const afterA = await new Promise(r => B.waiters.push({ phase: 'question', resolve: r }));
  assert.deepStrictEqual(afterA.answered, [{ nrp: '5025211001' }], 'Ani tercatat menjawab, benar/salah belum dibuka');
  A.send('submit', { text: qs[0].a }); // kesempatan kedua diabaikan
  B.send('submit', { text: qs[0].a.toLowerCase() });
  const solved = await solvedP;
  const top = solved.lastResult.top;
  assert.deepStrictEqual(top.map(t => t.name).sort(), ['Ani', 'Budi']);
  assert.ok(top[0].ms <= top[1].ms && top.every(t => t.points >= 500 && t.points <= 1000));
  assert.strictEqual(solved.lastResult.correct, 2);
  // Soal 2: Budi benar, Ani salah -> keduanya sudah menjawab, soal selesai tanpa admin.
  await B.wait('question');
  const solved2P = B.wait('solved');
  B.send('submit', { text: qs[1].a });
  A.send('submit', { text: 'X'.repeat(norm(qs[1].a).length) });
  const solved2 = await solved2P;
  assert.strictEqual(solved2.lastResult.correct, 1);
  assert.strictEqual(solved2.lastResult.answered, 2);
  assert.strictEqual(solved2.answered.find(a => a.nrp === '5025211001').points, 0);
  for (let i = 2; i < qs.length; i++) { await B.wait('question'); admin.send('admin:skip', { code }); }
  const fin = await B.wait('finished');
  assert.strictEqual(fin.results.length, qs.length);
  assert.strictEqual(fin.results[1].top[0].name, 'Budi');
  assert.strictEqual(fin.results[2].top.length, 0);
  assert.strictEqual(fin.leaderboard.individuals[0].name, 'Budi', 'Budi benar 2 soal');
  assert.strictEqual(fin.leaderboard.individuals.length, 2);
  assert.deepStrictEqual(fin.leaderboard.groups.map(g => g.group), ['4', '3']);
  await new Promise(r => setTimeout(r, 300)); // riwayat disimpan async
  const { history } = await admin.req('admin:watch', { code });
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].leaderboard.individuals[0].name, 'Budi');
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
  assert.deepStrictEqual(rows.map(r => r.id), ['001_init.sql', '002_room_game_name.sql', '003_answers_scoring.sql', '004_answer_once.sql']);
  await db.end();
  console.log('OK');
  done(0);
} catch (e) { console.error(e); done(1); }
