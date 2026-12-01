<script setup>
// Daftar peringkat 1-3. items: [{ name?, nrp?, group, score?|points?, ms? }]
defineProps({ items: { type: Array, required: true }, kind: { type: String, default: 'player' } });
const MEDALS = ['1', '2', '3'];
const sec = ms => (ms / 1000).toFixed(1) + ' dtk';
</script>

<template>
  <ol class="top">
    <li v-if="!items.length" class="muted">Belum ada yang menjawab benar.</li>
    <li v-for="(it, i) in items" :key="i" :class="'rank' + (i + 1)">
      <span class="medal">{{ MEDALS[i] }}</span>
      <span class="who">
        <template v-if="kind === 'group'"><b>Kelompok {{ it.group }}</b> <small class="muted">{{ it.members }} anggota menjawab</small></template>
        <template v-else><b>{{ it.name }}</b> <small class="muted">Kel. {{ it.group }} · {{ it.nrp }}</small></template>
      </span>
      <span class="pts">
        <template v-if="it.ms !== undefined">{{ sec(it.ms) }} · </template>{{ it.score ?? it.points }} poin
      </span>
    </li>
  </ol>
</template>

<style scoped>
.top { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; text-align: left; }
.top li { display: flex; align-items: center; gap: 12px; background: var(--panel2); border-radius: 12px; padding: 10px 14px; }
.medal { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; font-weight: 900; color: #241a00; background: #cfc9ef; flex: none; }
.rank1 .medal { background: #ffcc33; }
.rank2 .medal { background: #d9dde6; }
.rank3 .medal { background: #e0a46a; }
.who { flex: 1; min-width: 0; }
.who small { display: block; }
.pts { font-weight: 800; white-space: nowrap; }
</style>
