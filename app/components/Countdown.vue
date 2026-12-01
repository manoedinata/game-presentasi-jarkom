<script setup>
// Hitung mundur lokal (tidak bergantung jam server). Pasang ulang dengan :key untuk reset.

const props = defineProps({ seconds: { type: Number, required: true } });
const n = ref(props.seconds);
let t;
onMounted(() => { t = setInterval(() => { if (n.value > 1) n.value--; else clearInterval(t); }, 1000); });
onUnmounted(() => clearInterval(t));
</script>

<template><slot :n="n">{{ n }}</slot></template>
