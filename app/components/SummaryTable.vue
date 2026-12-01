<script setup>
defineProps({ results: { type: Array, required: true } });
// Riwayat lama (sebelum sistem poin) menyimpan satu `winner` per soal.
const topOf = r => r.top ?? (r.winner ? [r.winner] : []);
</script>

<template>
  <table>
    <tr><th>No</th><th>Soal</th><th>Jawaban</th><th>Top 3 tercepat</th><th>Benar</th></tr>
    <tr v-for="r in results" :key="r.no">
      <td>{{ r.no }}</td><td>{{ r.q }}</td><td><b>{{ r.a }}</b></td>
      <td>
        <span v-if="!topOf(r).length" class="muted">—</span>
        <div v-for="(t, i) in topOf(r)" :key="i">{{ i + 1 }}. {{ t.name }} <span class="muted">(Kel. {{ t.group }}<template v-if="t.ms !== undefined"> · {{ (t.ms / 1000).toFixed(1) }} dtk</template>)</span></div>
      </td>
      <td>{{ r.correct ?? topOf(r).length }}<template v-if="r.players !== undefined">/{{ r.players }}</template></td>
    </tr>
  </table>
</template>
