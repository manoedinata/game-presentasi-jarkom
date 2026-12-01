<script setup>
const route = useRoute();
const router = useRouter();
const { store } = useGame();
// Judul tab mengikuti nama game ruangan.
useHead({ title: () => (route.meta.admin ? 'Admin' : gameName() || 'Masuk Ruangan') });
const PHASE_ROUTE = { lobby: '/lobby', countdown: '/countdown', question: '/soal', solved: '/soal', finished: '/rangkuman' };

// Halaman peserta mengikuti fase game dari server.
watchEffect(() => {
  if (route.meta.admin) return;
  const target = !store.me ? '/' : store.state && PHASE_ROUTE[store.state.phase];
  if (target && route.path !== target) router.replace(target);
});
</script>

<template>
  <NuxtLoadingIndicator color="#ffb020" :height="4" />
  <NuxtPage />
</template>
