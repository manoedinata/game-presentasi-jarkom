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
    <p class="muted">{{ r.correct }} dari {{ r.players }} peserta menjawab benar</p>
    <TopList :items="r.top" />
    <p v-if="store.me && !$route.meta.admin" class="mine">
      <template v-if="mine">Kamu benar · +{{ mine.points }} poin</template>
      <template v-else>Kamu belum menjawab benar di soal ini</template>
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
</style>
