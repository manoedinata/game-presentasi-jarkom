// Satu koneksi WebSocket ke server game, dipakai semua halaman.
const store = reactive({
  // Peserta
  state: null, // snapshot room yang diikuti
  me: null, // { name, nrp, group, code }
  pendingRoom: null, // { code, gameName } setelah kode ruangan valid (langkah 1 login), disimpan di localStorage
  joinError: '',
  // Admin
  admin: null, // { urls } setelah login
  adminPending: false, // sedang login ulang otomatis (sesi tersimpan), form login disembunyikan
  rooms: [],
  watch: null, // kode room yang sedang dikelola
  adminState: null, // snapshot room yang dikelola
  roomQuestions: [],
  roomHistory: [], // riwayat hasil game room yang dikelola
  progress: {}, // nrp -> jumlah kotak terisi (soal yang sedang berjalan)
});
const pending = new Map();
let ws = null;
let seq = 0;
let retryDelay = 500;
let loading = null; // loading bar Nuxt, diambil saat useGame() pertama dipanggil dari setup
let inFlight = 0;

function setMe(me) {
  store.me = me;
  if (me) localStorage.setItem('me', JSON.stringify(me));
  else { localStorage.removeItem('me'); store.state = null; }
}

const isAdminPage = () => /^\/(admin|layar)\b/.test(location.pathname);

function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/_ws`);
  ws.onopen = async () => {
    retryDelay = 500;
    // Masuk ulang otomatis setelah refresh / putus.
    if (store.me && !isAdminPage()) join(store.me);
    const pass = sessionStorage.getItem('adminPass');
    if (pass && isAdminPage() && await adminLogin(pass) && store.watch) watch(store.watch);
  };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.type === 'state') store.state = m.state;
    else if (m.type === 'reset') { if (m.clear) setMe(null); }
    else if (m.type === 'rooms') store.rooms = m.rooms;
    else if (m.type === 'roomState') {
      if (m.state.code !== store.watch) return;
      if (m.state.index !== store.adminState?.index || m.state.phase !== 'question') store.progress = {};
      store.adminState = m.state;
    }
    else if (m.type === 'progress') store.progress[m.nrp] = m.filled;
    else if (m.type === 'history') { if (m.code === store.watch) store.roomHistory = m.history; }
    else if (m.type === 'roomDeleted') { if (m.code === store.watch) store.adminState = null; }
    else if (m.type === 'reply') { pending.get(m.id)?.(m); pending.delete(m.id); }
  };
  // Di Vercel koneksi diputus saat batas durasi fungsi: sambung ulang otomatis.
  ws.onclose = () => { setTimeout(connect, retryDelay); retryDelay = Math.min(retryDelay * 2, 10000); };
}

function send(type, data = {}) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ ...data, type }));
}

// Request ke server menampilkan loading bar di atas sampai balasan datang.
function request(type, data = {}) {
  if (inFlight++ === 0) loading?.start();
  return new Promise(resolve => {
    const id = ++seq;
    pending.set(id, res => {
      if (--inFlight === 0) loading?.finish();
      resolve(res);
    });
    send(type, { ...data, id });
  });
}

async function join(data) {
  const res = await request('join', data);
  if (res.ok) { store.joinError = ''; setMe({ ...res.me, code: data.code }); }
  else { store.joinError = res.error; setMe(null); if (res.noRoom) setPendingRoom(null); }
}

function setPendingRoom(room) {
  store.pendingRoom = room;
  if (room) localStorage.setItem('room', JSON.stringify(room));
  else localStorage.removeItem('room');
}

async function checkRoom(code) {
  const res = await request('checkRoom', { code });
  store.joinError = res.ok ? '' : res.error;
  setPendingRoom(res.ok ? { code: res.code, gameName: res.gameName, started: res.started } : null);
}

// Keluar dari ruangan agar bisa memilih ruangan lain.
function logout() {
  send('leave');
  setMe(null);
  setPendingRoom(null);
  store.joinError = '';
}

async function adminLogin(pass) {
  const res = await request('admin:login', { pass });
  store.adminPending = false;
  if (!res.ok) { sessionStorage.removeItem('adminPass'); return false; }
  sessionStorage.setItem('adminPass', pass);
  store.admin = { urls: res.urls };
  store.rooms = res.rooms;
  return true;
}

async function watch(code) {
  store.watch = code;
  store.adminState = null;
  const res = await request('admin:watch', { code });
  if (res.ok) { store.roomQuestions = res.questions; store.roomHistory = res.history; }
  return res.ok;
}

// Perintah admin untuk room yang sedang dikelola.
const adminSend = (type, data = {}) => send(type, { ...data, code: store.watch });
const adminRequest = (type, data = {}) => request(type, { code: store.watch, ...data });

export const gameName = () => store.state?.gameName || store.pendingRoom?.gameName || '';

export function useGame() {
  if (!ws && import.meta.client) {
    loading = useLoadingIndicator();
    store.me = JSON.parse(localStorage.getItem('me') || 'null');
    store.pendingRoom = JSON.parse(localStorage.getItem('room') || 'null');
    store.adminPending = !!sessionStorage.getItem('adminPass') && isAdminPage();
    connect();
  }
  return { store, send, request, join, checkRoom, setPendingRoom, logout, adminLogin, watch, adminSend, adminRequest };
}
