<script setup>
// Layar presentasi (share screen ke monitor): ikut fase game ruangan secara langsung.
definePageMeta({ admin: true });
const route = useRoute();
const { store, watch: watchRoom } = useGame();
const notFound = ref(false);
const origin = location.origin;

async function open() {
  if (store.admin) notFound.value = !(await watchRoom(route.params.code));
}
watchEffect(() => { if (store.admin && store.watch !== route.params.code) open(); });
onUnmounted(() => { store.watch = null; store.adminState = null; });

const s = computed(() => store.adminState);
const words = computed(() => (s.value?.mask || '').split(' ').filter(Boolean));
useHead({ title: () => (s.value ? `Layar · ${s.value.gameName}` : 'Layar') });
</script>

<template>
  <AdminLogin v-if="!store.admin" />
  <section v-else-if="notFound" class="screen"><p>Ruangan tidak ditemukan.</p></section>

  <div v-else-if="s" class="stage">
    <header>
      <h1>{{ s.gameName }}</h1>
      <div class="join">Masuk di <b>{{ origin.replace(/^https?:\/\//, '') }}</b> · kode <b class="code-sm">{{ s.code }}</b></div>
    </header>

    <!-- Lobby -->
    <main v-if="s.phase === 'lobby'" class="center">
      <div class="muted">Kode ruangan</div>
      <div class="code big-code">{{ s.code }}</div>
      <p class="muted">{{ s.players.length }} peserta sudah masuk</p>
      <PlayerList :players="s.players" />
    </main>

    <!-- Countdown -->
    <main v-else-if="s.phase === 'countdown'" class="center">
      <p class="qnum">Soal {{ s.index + 1 }} dari {{ s.total }}</p>
      <div class="count"><Countdown :key="s.index" :seconds="3" /></div>
    </main>

    <!-- Soal berjalan / selesai: soal di kiri, leaderboard sementara di kanan -->
    <main v-else-if="s.phase === 'question' || s.phase === 'solved'" class="split">
      <div class="left">
        <p class="qnum">Soal {{ s.index + 1 }} dari {{ s.total }}</p>
        <template v-if="s.phase === 'question'">
          <div class="timer"><Countdown :key="s.index" :seconds="Math.ceil(s.msLeft / 1000)" /></div>
          <div class="qtext">{{ s.question }}</div>
          <div class="boxes">
            <div v-for="(w, i) in words" :key="i" class="word">
              <span v-for="(c, j) in w" :key="j" :class="c === '_' ? 'cell' : 'sep'">{{ c === '_' ? '' : c }}</span>
            </div>
          </div>
          <p class="answered">{{ s.answered.length }} / {{ s.players.length }} peserta sudah menjawab</p>
        </template>
        <template v-else>
          <div class="qtext">{{ s.question }}</div>
          <p class="reveal">Jawaban: <b>{{ s.lastResult.a }}</b></p>
          <p class="muted">{{ s.lastResult.correct }} benar dari {{ s.lastResult.answered ?? s.lastResult.correct }} yang menjawab ({{ s.lastResult.players }} peserta)</p>
          <h2>Tercepat di soal ini</h2>
          <TopList :items="s.lastResult.top" />
        </template>
      </div>
      <aside class="right">
        <h2>Leaderboard sementara</h2>
        <TopList :items="s.standings?.individuals || []" />
        <h2>Kelompok</h2>
        <TopList :items="s.standings?.groups || []" kind="group" />
      </aside>
    </main>

    <!-- Selesai -->
    <main v-else-if="s.phase === 'finished'" class="center">
      <h2 class="final">Leaderboard Akhir</h2>
      <Leaderboard :board="s.leaderboard" />
    </main>
  </div>
</template>

<style scoped>
.stage { min-height: 100vh; padding: 24px 40px; display: flex; flex-direction: column; gap: 24px; }
header { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 12px; }
header h1 { font-size: clamp(24px, 3vw, 40px); }
.join { font-size: 20px; color: var(--muted); }
.code-sm { color: var(--accent); letter-spacing: 3px; }
.center { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; text-align: center; }
.big-code { font-size: clamp(80px, 14vw, 180px); letter-spacing: 16px; }
.split { flex: 1; display: grid; grid-template-columns: 3fr 2fr; gap: 32px; align-items: start; }
.left { display: flex; flex-direction: column; align-items: center; gap: 20px; text-align: center; padding-top: 24px; }
.right { background: var(--panel); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
.timer { font-size: 96px; font-weight: 900; color: var(--accent); line-height: 1; }
.qtext { font-size: clamp(28px, 3.4vw, 52px); }
.boxes { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px 28px; }
.word { display: flex; gap: 8px; }
.cell { width: 52px; height: 60px; background: var(--box); border-radius: 8px; border: 3px solid var(--panel2); }
.sep { font-size: 32px; font-weight: 800; align-self: center; }
.answered { font-size: 28px; font-weight: 800; color: var(--ok); }
.reveal { font-size: 36px; }
.reveal b { color: var(--ok); letter-spacing: 3px; }
.final { font-size: 48px; }
p { margin: 0; }
@media (max-width: 900px) { .split { grid-template-columns: 1fr; } }
</style>
