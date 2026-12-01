<script setup>
const { store, send } = useGame();
</script>

<template>
  <!-- Copy-paste dimatikan selama main. -->
  <section v-if="store.state?.mask" class="screen no-copy" @copy.prevent @cut.prevent @paste.prevent @contextmenu.prevent>
    <p class="qnum">{{ gameName() }} · Soal {{ store.state.index + 1 }} dari {{ store.state.total }}</p>
    <div class="qtext">{{ store.state.question }}</div>
    <LetterBoxes :key="store.state.index" :mask="store.state.mask" :disabled="store.state.phase === 'solved'"
      @type="text => send('answer', { text })" />
    <p class="muted">Ketik jawabannya. Yang pertama benar menang!</p>
    <div v-if="store.state.phase === 'solved'" class="overlay"><SolvedPopup :state="store.state" /></div>
  </section>
</template>

<style scoped>
.no-copy { user-select: none; -webkit-user-select: none; }
/* iOS Safari: input di dalam user-select:none tidak bisa diketik */
.no-copy :deep(input) { user-select: text; -webkit-user-select: text; }
</style>
