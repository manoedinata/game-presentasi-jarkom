<script setup>
const { store, send } = useGame();
const s = computed(() => store.state);
const answered = computed(() => s.value?.answered?.some(a => a.nrp === store.me?.nrp));
</script>

<template>
  <!-- Copy-paste dimatikan selama main. -->
  <section v-if="s?.mask" class="screen no-copy" @copy.prevent @cut.prevent @paste.prevent @contextmenu.prevent>
    <p class="qnum">{{ gameName() }} · Soal {{ s.index + 1 }} dari {{ s.total }}</p>
    <div v-if="s.phase === 'question'" class="timer">
      <Countdown :key="s.index" :seconds="Math.ceil(s.msLeft / 1000)" />
    </div>
    <div class="qtext">{{ s.question }}</div>
    <LetterBoxes :key="s.index" :mask="s.mask" :disabled="s.phase !== 'question' || answered"
      @type="text => send('answer', { text })" />
    <p v-if="answered" class="done">Benar! Menunggu peserta lain atau waktu habis…</p>
    <p v-else class="muted">Ketik jawabannya sebelum waktu habis. Makin cepat, makin besar poinnya!</p>
    <p class="muted">{{ s.answered.length }} dari {{ s.players.length }} peserta sudah benar</p>
    <div v-if="s.phase === 'solved'" class="overlay"><SolvedPopup :state="s" /></div>
  </section>
</template>

<style scoped>
.no-copy { user-select: none; -webkit-user-select: none; }
/* iOS Safari: input di dalam user-select:none tidak bisa diketik */
.no-copy :deep(input) { user-select: text; -webkit-user-select: text; }
.timer { font-size: 44px; font-weight: 900; color: var(--accent); line-height: 1; }
.done { font-weight: 800; color: var(--ok); }
p { margin: 0; }
</style>
