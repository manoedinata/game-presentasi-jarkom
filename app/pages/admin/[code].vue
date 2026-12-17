<script setup>
definePageMeta({ admin: true });
const route = useRoute();
const { store, watch: watchRoom, adminSend, adminRequest } = useGame();

const questions = ref([]);
const origin = location.origin;
const info = reactive({ name: '', gameName: '', questionSeconds: 30 });
const infoMsg = ref('');
async function saveInfo() {
  const res = await adminRequest('admin:updateRoom', { ...info });
  infoMsg.value = res.ok ? 'Tersimpan.' : res.error;
}
// Isi form saat data room pertama kali datang / ganti room.
watch(() => store.adminState?.code, () => {
  if (store.adminState) Object.assign(info, { name: store.adminState.name, gameName: store.adminState.gameName, questionSeconds: store.adminState.questionSeconds });
  infoMsg.value = '';
}, { immediate: true });
const saveMsg = ref('');
const notFound = ref(false);

const setQuestions = list => { questions.value = list.length ? list.map(q => ({ ...q })) : [{ q: '', a: '' }]; };
async function open() {
  if (!store.admin) return;
  notFound.value = !(await watchRoom(route.params.code));
  setQuestions(store.roomQuestions);
}
// Buka room setelah login (atau login ulang otomatis).
watchEffect(() => { if (store.admin && store.watch !== route.params.code) open(); });
onUnmounted(() => { store.watch = null; store.adminState = null; });

async function save() {
  const res = await adminRequest('admin:saveQuestions', { questions: questions.value });
  saveMsg.value = res.ok ? `Tersimpan: ${res.questions.length} soal.` : res.error;
  if (res.ok) setQuestions(res.questions);
}
function remove() {
  if (!confirm(`Hapus ruangan ${s.value.name} (${s.value.code})? Semua soal & peserta di ruangan ini hilang.`)) return;
  adminSend('admin:deleteRoom');
  navigateTo('/admin');
}

// Rekap nilai xlsx: Kelompok (sel digabung), No (urut dalam kelompok), NRP, Nama, Angkatan (dari digit ke-5/6 NRP), Nilai.
async function downloadScores(list, label) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const rows = [...list].sort((a, b) => a.group.localeCompare(b.group, 'id', { numeric: true }) || a.name.localeCompare(b.name, 'id'));
  const border = { borderStyle: 'thin', borderColor: '#999999' };
  const head = ['Kelompok', 'No', 'NRP', 'Nama Mahasiswa', 'Angkatan', 'Nilai']
    .map(value => ({ value, ...border, fontWeight: 'bold', textColor: '#FFFFFF', backgroundColor: '#1F4E66', align: 'center' }));
  let no = 0;
  const body = rows.map((r, i) => {
    const first = i === 0 || rows[i - 1].group !== r.group;
    no = first ? 1 : no + 1;
    const size = rows.filter(x => x.group === r.group).length;
    return [
      first ? { value: r.group, rowSpan: size, align: 'center', alignVertical: 'bottom', fontWeight: 'bold', ...border } : null,
      { value: no, align: 'center', ...border },
      { value: r.nrp, align: 'center', ...border },
      { value: r.name, ...border },
      { value: /^\d{10}$/.test(r.nrp) ? 2000 + Number(r.nrp.slice(4, 6)) : '', align: 'center', ...border },
      { value: r.nilai, ...border },
    ];
  });
  await writeXlsxFile([head, ...body], {
    sheet: 'Sheet1', stickyRowsCount: 1,
    columns: [{ width: 11 }, { width: 6 }, { width: 14 }, { width: 34 }, { width: 10 }, { width: 8 }],
  }).toFile(`nilai-${s.value.name}-${s.value.code}-${label}.xlsx`);
}
async function downloadCurrent() {
  const res = await adminRequest('admin:scores');
  if (res.ok) await downloadScores(res.rows, 'sekarang');
}
const fmtDate = d => new Date(d).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const fileDate = d => new Date(d).toLocaleString('sv-SE').slice(0, 16).replace(/[ :]/g, '-');

const s = computed(() => store.adminState);
const PHASE = { lobby: 'Lobby — menunggu peserta', countdown: 'Hitung mundur', question: 'Soal berjalan', solved: 'Soal selesai', finished: 'Game selesai' };
const canEdit = computed(() => s.value && ['lobby', 'finished'].includes(s.value.phase));
const boxCount = computed(() => (s.value?.mask || '').replace(/[^_]/g, '').length);
</script>

<template>
  <AdminLogin v-if="!store.admin" />
  <section v-else-if="notFound" class="screen">
    <p>Ruangan tidak ditemukan.</p>
    <NuxtLink to="/admin"><button>Kembali ke daftar ruangan</button></NuxtLink>
  </section>

  <div v-else-if="s" class="wrap">
    <NuxtLink to="/admin" class="muted">← Semua ruangan</NuxtLink>
    <div class="card wide">
      <div class="row spread">
        <div>
          <div class="muted">{{ s.name }} · {{ s.gameName }} · kode ruangan</div>
          <div class="code">{{ s.code }}</div>
          <div class="muted">Peserta buka: {{ store.admin.urls.length ? store.admin.urls.join('  atau  ') : origin }}</div>
        </div>
        <div class="row">
          <button :disabled="s.phase !== 'lobby' || !s.total" @click="adminSend('admin:start')">Start Game</button>
          <button class="secondary" :disabled="s.phase !== 'question'" @click="adminSend('admin:skip')">Akhiri soal sekarang</button>
          <button class="secondary" @click="adminSend('admin:reset', { keepPlayers: true })">Main lagi (peserta tetap)</button>
          <button class="danger" @click="adminSend('admin:reset', { keepPlayers: false })">Reset semua</button>
          <NuxtLink :to="`/layar/${s.code}`" target="_blank"><button class="secondary">Buka layar presentasi</button></NuxtLink>
          <button class="secondary" :disabled="!s.players.length" @click="downloadCurrent">Unduh nilai (xlsx)</button>
          <button class="danger" @click="remove">Hapus ruangan</button>
        </div>
      </div>
      <div class="muted">
        Status: {{ PHASE[s.phase] }} · {{ s.index >= 0 ? `Soal ${s.index + 1}/${s.total}` : `${s.total} soal siap` }}
      </div>
    </div>

    <form class="card wide" @submit.prevent="saveInfo">
      <h2>Pengaturan ruangan</h2>
      <div class="row">
        <label style="flex:1">Nama ruangan <input v-model.trim="info.name" maxlength="60" required></label>
        <label style="flex:1">Nama game (tampil di halaman pemain) <input v-model.trim="info.gameName" maxlength="80" required></label>
        <label>Waktu per soal (detik) <input v-model.number="info.questionSeconds" type="number" min="5" max="300" required style="width:140px"></label>
      </div>
      <div class="row"><button>Simpan pengaturan</button><span class="muted">{{ infoMsg }}</span></div>
    </form>

    <!-- Tampilan langsung (bisa diproyeksikan) -->
    <div v-if="['countdown', 'question', 'solved'].includes(s.phase)" class="card wide live">
      <p class="qnum">Soal {{ s.index + 1 }} dari {{ s.total }}</p>
      <div v-if="s.phase === 'countdown'" class="count"><Countdown :key="s.index" :seconds="3" /></div>
      <template v-else>
        <div v-if="s.phase === 'question'" class="count small-count"><Countdown :key="s.index" :seconds="Math.ceil(s.msLeft / 1000)" /></div>
        <div class="qtext">{{ s.question }}</div>
        <p v-if="s.phase === 'question'" class="muted">{{ s.answered.length }} dari {{ s.players.length }} peserta sudah menjawab</p>
        <div class="mask">{{ s.mask.replace(/_/g, '□') }}</div>
        <SolvedPopup v-if="s.phase === 'solved'" :state="s" />
      </template>
    </div>
    <template v-if="s.phase === 'finished'">
      <Leaderboard :board="s.leaderboard" />
      <SummaryTable :results="s.results" />
    </template>

    <div class="card wide">
      <h2>Peserta ({{ s.players.length }})</h2>
      <PlayerList :players="s.players" class="left" v-slot="{ player }">
        <div v-if="s.answered?.some(a => a.nrp === player.nrp)" class="ok-mark">✓ sudah menjawab</div>
        <div v-else-if="s.phase === 'question' && boxCount" class="bar"><i :style="{ width: Math.min(100, (store.progress[player.nrp] || 0) / boxCount * 100) + '%' }" /></div>
        <button v-if="s.phase === 'lobby'" class="secondary small" @click="adminSend('admin:kick', { nrp: player.nrp })">Keluarkan</button>
      </PlayerList>
    </div>

    <div class="card wide">
      <div class="row spread">
        <h2>Soal</h2>
        <div class="row">
          <button class="secondary" @click="questions.push({ q: '', a: '' })">+ Tambah soal</button>
          <button :disabled="!canEdit" @click="save">Simpan soal</button>
        </div>
      </div>
      <p class="muted" style="margin:0">Jawaban berupa satu kalimat. Huruf &amp; angka jadi kotak isian; spasi dan tanda baca jadi pemisah (tidak perlu diketik).</p>
      <div v-for="(q, i) in questions" :key="i" class="qrow">
        <b>{{ i + 1 }}.</b>
        <textarea v-model="q.q" placeholder="Teks soal" />
        <textarea v-model="q.a" placeholder="Jawaban benar" />
        <button class="danger" @click="questions.splice(i, 1)">Hapus</button>
      </div>
      <p class="muted" style="margin:0">{{ saveMsg }}</p>
    </div>

    <div class="card wide">
      <h2>Riwayat game ({{ store.roomHistory.length }})</h2>
      <p v-if="!store.roomHistory.length" class="muted" style="margin:0">Belum ada game yang selesai di ruangan ini.</p>
      <details v-for="(h, i) in store.roomHistory" :key="h.id" class="hist">
        <summary>
          <span class="hist-no">#{{ store.roomHistory.length - i }}</span>
          <span class="hist-main">
            <b>{{ fmtDate(h.finished_at) }}</b>
            <span class="muted">
              {{ h.results.length }} soal<template v-if="h.scores"> · {{ h.scores.length }} peserta</template>
              <template v-if="h.leaderboard?.individuals?.[0]"> · Juara: {{ h.leaderboard.individuals[0].name }}</template>
            </span>
          </span>
          <button class="secondary small-btn" :disabled="!h.scores?.length"
            :title="h.scores ? '' : 'Game lama: nilai per peserta belum tersimpan'"
            @click.prevent="downloadScores(h.scores, fileDate(h.finished_at))">Unduh nilai (xlsx)</button>
        </summary>
        <div class="hist-body">
          <Leaderboard v-if="h.leaderboard" :board="h.leaderboard" />
          <SummaryTable :results="h.results" />
        </div>
      </details>
    </div>
  </div>
</template>

<style scoped>
.live { align-items: center; text-align: center; }
.mask { font-size: 28px; letter-spacing: 6px; font-weight: 800; }
.qrow { display: grid; grid-template-columns: 30px 1fr 1fr auto; gap: 8px; align-items: start; }
.qrow textarea { resize: vertical; min-height: 44px; }
.left { justify-content: flex-start; max-width: none; }
.small-count { font-size: 56px; animation: none; }
.hist { background: var(--bg); border-radius: 12px; }
.hist[open] { outline: 2px solid var(--panel2); }
.hist summary { display: flex; align-items: center; gap: 14px; padding: 12px 16px; list-style: none; }
.hist summary::-webkit-details-marker { display: none; }
.hist summary:hover { background: var(--panel2); border-radius: 12px; }
.hist-no { font-weight: 900; color: var(--accent); min-width: 36px; }
.hist-main { flex: 1; display: flex; flex-direction: column; line-height: 1.3; }
.hist-main .muted { font-size: 14px; }
.hist summary::after { content: '▾'; color: var(--muted); transition: transform .15s; }
.hist[open] summary::after { transform: rotate(180deg); }
.hist-body { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 4px 16px 16px; }
.small-btn { padding: 6px 12px; font-size: 14px; }
.ok-mark { color: var(--ok); font-weight: 800; font-size: 13px; }
.small { padding: 2px 8px; font-size: 12px; margin-top: 4px; }
</style>
