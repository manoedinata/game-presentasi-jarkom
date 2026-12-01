<script setup>
const { store, send } = useGame();
</script>

<template>
  <section v-if="store.state?.mask" class="screen">
    <p class="qnum">{{ gameName() }} · Soal {{ store.state.index + 1 }} dari {{ store.state.total }}</p>
    <div class="qtext">{{ store.state.question }}</div>
    <LetterBoxes :key="store.state.index" :mask="store.state.mask" :disabled="store.state.phase === 'solved'"
      @type="text => send('answer', { text })" />
    <p class="muted">Ketik jawabannya. Yang pertama benar menang!</p>
    <div v-if="store.state.phase === 'solved'" class="overlay"><SolvedPopup :state="store.state" /></div>
  </section>
</template>
