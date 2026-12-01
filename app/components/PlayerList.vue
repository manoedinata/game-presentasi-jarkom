<script setup>
defineProps({ players: { type: Array, required: true }, meNrp: String });
const COLORS = ['#e8505b', '#f9a826', '#14b1ab', '#5d6cf2', '#c64ff0', '#2ecc8f', '#ff7a45', '#3fa7f5'];
const groupColor = g => COLORS[[...String(g)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = n => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
</script>

<template>
  <div class="players">
    <p v-if="!players.length" class="muted">Belum ada peserta.</p>
    <div v-for="p in players" :key="p.nrp" class="player" :class="{ offline: !p.online, me: p.nrp === meNrp }">
      <div class="avatar" :style="{ background: groupColor(p.group) }">{{ initials(p.name) }}</div>
      <div>
        <b>{{ p.name }}</b><small>Kel. {{ p.group }} · {{ p.nrp }}<template v-if="!p.online"> · offline</template></small>
        <slot :player="p" />
      </div>
    </div>
  </div>
</template>
