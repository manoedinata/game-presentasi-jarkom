<script setup>
const { store } = useGame();
</script>

<template>
  <section class="screen">
    <h1>Rangkuman Soal</h1>
    <SummaryTable v-if="store.state?.results" :results="store.state.results" />
  </section>
</template>
