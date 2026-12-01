<script setup>
const { store } = useGame();
</script>

<template>
  <section class="screen">
    <h1>{{ gameName() }}</h1>
    <p class="muted">Rangkuman soal</p>
    <SummaryTable v-if="store.state?.results" :results="store.state.results" />
  </section>
</template>
