<script setup>
const { store } = useGame();
</script>

<template>
  <section class="screen">
    <h1>{{ gameName() }}</h1>
    <p class="muted">Lobby · menunggu admin memulai game…</p>
    <PlayerList v-if="store.state" :players="store.state.players" :me-nrp="store.me?.nrp" />
  </section>
</template>
