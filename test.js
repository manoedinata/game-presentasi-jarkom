// Self-check end-to-end: jalankan `npm run build` dulu.
// 2 room. Room 1: Budi benar duluan di soal 1, soal lain dilewati. Room 2 tidak terpengaruh.
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { norm, mask } from './server/utils/game.js';

assert.strictEqual(norm('Domain Name-System!'), 'DOMAINNAMESYSTEM');
assert.strictEqual(mask('Ab c-1'), '__ _-_');

const PORT = 3999;
const srv = spawn('node', ['.output/server/index.mjs'], { env: { ...process.env, DATABASE_URL: '', PORT, ADMIN_PASS: 'pw', ROOMS_FILE: path.join(os.tmpdir(), `rooms-test-${process.pid}.json`) }, stdio: 'inherit' });
const done = code => { srv.kill(); process.exit(code); };
setTimeout(() => { console.error('timeout'); done(1); }, 30000);

function client() {
  const ws = new WebSocket(`ws://localhost:${PORT}/_ws`);
  const c = { ws, seq: 0, waiters: [], pending: new Map() };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'reply') c.pending.get(m.id)?.(m);
    if (m.type === 'state') c.waiters = c.waiters.filter(w => !(w.phase === m.state.phase && (w.resolve(m.state), true)));
  };
  c.send = (type, data = {}) => ws.send(JSON.stringify({ ...data, type }));
  c.req = (type, data = {}) => new Promise(r => { const id = ++c.seq; c.pending.set(id, r); c.send(type, { ...data, id }); });
  c.wait = phase => new Promise(resolve => c.waiters.push({ phase, resolve }));
  return new Promise((r, j) => { ws.onopen = () => r(c); ws.onerror = j; });
}

(async () => {
  let admin;
  for (let i = 0; i < 50 && !admin; i++) admin = await client().catch(() => new Promise(r => setTimeout(r, 200)));
  const A = await client(), B = await client();
  assert.strictEqual((await admin.req('admin:login', { pass: 'x' })).ok, false);
  assert.ok((await admin.req('admin:login', { pass: 'pw' })).ok);
  const { code } = await admin.req('admin:createRoom', { name: 'Kelas A' });
  const { code: code2 } = await admin.req('admin:createRoom', { name: 'Kelas B' });
  assert.notStrictEqual(code, code2);
  const { questions: qs } = await admin.req('admin:watch', { code });
  assert.ok(qs.length >= 2, 'room baru memakai questions.json sebagai template');
  const C = await client();
  assert.strictEqual((await A.req('join', { code: '0000', name: 'A', nrp: '1', group: '1' })).ok, false);
  assert.ok((await A.req('join', { code, name: 'Ani', nrp: '5025211001', group: '3' })).ok);
  assert.ok((await B.req('join', { code, name: 'Budi', nrp: '5025211002', group: '4' })).ok);
  assert.ok((await C.req('join', { code: code2, name: 'Cici', nrp: '5025211003', group: '1' })).ok);
  C.waiters.push({ phase: 'countdown', resolve: () => assert.fail('room 2 ikut mulai') });
  B.send('admin:start', { code }); // bukan admin: harus diabaikan
  admin.send('admin:start', { code });
  const q1 = await B.wait('question');
  assert.strictEqual(q1.mask, mask(qs[0].a));
  assert.strictEqual(q1.players.length, 2);
  const solvedP = B.wait('solved');
  A.send('answer', { text: 'DOMAIN NAME SYSTEX' });
  B.send('answer', { text: qs[0].a.toLowerCase() });
  assert.strictEqual((await solvedP).lastResult.winner.name, 'Budi');
  for (let i = 1; i < qs.length; i++) { await B.wait('question'); admin.send('admin:skip', { code }); }
  const fin = await B.wait('finished');
  assert.strictEqual(fin.results.length, qs.length);
  assert.strictEqual(fin.results[1].winner, null);
  await new Promise(r => setTimeout(r, 300)); // riwayat disimpan async
  const { history } = await admin.req('admin:watch', { code });
  assert.strictEqual(history.length, 1);
  assert.strictEqual(history[0].results[0].winner.name, 'Budi');
  await admin.req('admin:deleteRoom', { code: code2 });
  assert.strictEqual((await A.req('join', { code: code2, name: 'X', nrp: '9', group: '1' })).ok, false);
  console.log('OK');
  done(0);
})().catch(e => { console.error(e); done(1); });
