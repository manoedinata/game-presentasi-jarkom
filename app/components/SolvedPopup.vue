<script setup>
const props = defineProps({ state: { type: Object, required: true } });
const { store } = useGame();
const r = computed(() => props.state.lastResult);
const mine = computed(() => store.me && props.state.answered?.find(a => a.nrp === store.me.nrp));
</script>

<template>
  <div class="popup">
    <h2>Soal selesai!</h2>
    <p class="muted">Jawaban: <span class="answer">{{ r.a }}</span></p>
    <p class="muted">{{ r.correct }} benar dari {{ r.answered ?? r.correct }} yang menjawab ({{ r.players }} peserta)</p>
    <TopList :items="r.top" />
    <p v-if="store.me && !$route.meta.admin" class="mine">
      <template v-if="mine?.correct">Kamu benar · +{{ mine.points }} poin</template>
      <template v-else-if="mine"><span class="wrong">Jawabanmu salah · 0 poin</span></template>
      <template v-else>Kamu tidak menjawab soal ini</template>
    </p>
    <Countdown :key="state.index" :seconds="6" v-slot="{ n }">
      <p class="muted">{{ state.index + 1 < state.total ? 'Soal berikutnya' : 'Leaderboard' }} dalam {{ n }}…</p>
    </Countdown>
  </div>
</template>

<style scoped>
.popup { display: flex; flex-direction: column; gap: 10px; }
.popup p { margin: 0; }
.mine { font-weight: 800; color: var(--ok); }
.wrong { color: var(--bad); }
</style>
