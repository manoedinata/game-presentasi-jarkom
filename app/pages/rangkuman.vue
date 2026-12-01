<script setup>
const { store } = useGame();
</script>

<template>
  <section class="screen">
    <h1>{{ gameName() }}</h1>
    <p class="muted">Leaderboard akhir</p>
    <Leaderboard v-if="store.state?.leaderboard" :board="store.state.leaderboard" />
    <h2>Rangkuman soal</h2>
    <SummaryTable v-if="store.state?.results" :results="store.state.results" />
  </section>
</template>
