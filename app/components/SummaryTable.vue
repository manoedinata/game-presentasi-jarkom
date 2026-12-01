<script setup>
defineProps({ results: { type: Array, required: true } });
</script>

<template>
  <table>
    <tr><th>No</th><th>Soal</th><th>Jawaban</th><th>Dijawab oleh</th></tr>
    <tr v-for="r in results" :key="r.no">
      <td>{{ r.no }}</td><td>{{ r.q }}</td><td><b>{{ r.a }}</b></td><td><Winner :winner="r.winner" /></td>
    </tr>
  </table>
</template>
