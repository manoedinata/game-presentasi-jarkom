<script setup>
defineProps({ winner: Object });
</script>

<template>
  <span v-if="winner">{{ winner.name }} <span class="muted">(Kel. {{ winner.group }} · {{ winner.nrp }})</span></span>
  <span v-else class="muted">Tidak ada (dilewati)</span>
</template>
