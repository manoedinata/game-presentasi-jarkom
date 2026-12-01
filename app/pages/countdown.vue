<script setup>
const { store } = useGame();
</script>

<template>
  <section v-if="store.state" class="screen">
    <h2>{{ gameName() }}</h2>
    <p class="qnum">Soal {{ store.state.index + 1 }} dari {{ store.state.total }}</p>
    <div class="count"><Countdown :key="store.state.index" :seconds="3" /></div>
  </section>
</template>
