<script setup>
defineProps({ state: { type: Object, required: true } });
</script>

<template>
  <div class="popup">
    <h2>Soal selesai!</h2>
    <p class="muted">Dijawab paling pertama oleh</p>
    <p class="winner"><Winner :winner="state.lastResult.winner" /></p>
    <p class="muted">Jawaban: <span class="answer">{{ state.lastResult.a }}</span></p>
    <Countdown :key="state.index" :seconds="4" v-slot="{ n }">
      <p class="muted">{{ state.index + 1 < state.total ? 'Soal berikutnya' : 'Rangkuman' }} dalam {{ n }}…</p>
    </Countdown>
  </div>
</template>
