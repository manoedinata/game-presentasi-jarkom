<script setup>
const { store, send } = useGame();
const s = computed(() => store.state);
const answered = computed(() => s.value?.answered?.some(a => a.nrp === store.me?.nrp));
const text = ref('');
const full = computed(() => text.value.length > 0 && !text.value.includes(' '));
watch(() => s.value?.index, () => { text.value = ''; });
const onType = t => { text.value = t; send('answer', { text: t }); };
// Satu kesempatan: hanya terkirim bila semua kotak terisi.
const submit = () => { if (full.value && !answered.value && s.value.phase === 'question') send('submit', { text: text.value }); };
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
      @type="onType" @submit="submit" />
    <p v-if="answered" class="done">Jawaban terkirim! Menunggu peserta lain atau waktu habis…</p>
    <template v-else-if="s.phase === 'question'">
      <button :disabled="!full" @click="submit">Kirim jawaban</button>
      <p class="muted">Hanya satu kesempatan. Makin cepat benar, makin besar poinnya!</p>
    </template>
    <p class="muted">{{ s.answered.length }} dari {{ s.players.length }} peserta sudah menjawab</p>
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
