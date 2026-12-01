<script setup>
defineProps({ board: { type: Object, required: true } });
</script>

<template>
  <div class="boards">
    <div class="card">
      <h2>Top 3 Individu</h2>
      <TopList :items="board.individuals" />
    </div>
    <div class="card">
      <h2>Top 3 Kelompok</h2>
      <TopList :items="board.groups" kind="group" />
    </div>
  </div>
</template>

<style scoped>
.boards { display: flex; flex-wrap: wrap; gap: 16px; justify-content: center; width: 100%; max-width: 900px; }
.boards .card { flex: 1 1 320px; }
</style>
