<script setup>
definePageMeta({ admin: true });
const { store, request } = useGame();
const name = ref('');
const gameNameInput = ref('');
const err = ref('');
const origin = location.origin;
const PHASE = { lobby: 'Lobby', countdown: 'Hitung mundur', question: 'Soal berjalan', solved: 'Soal selesai', finished: 'Selesai' };

async function create() {
  const res = await request('admin:createRoom', { name: name.value, gameName: gameNameInput.value });
  if (res.ok) navigateTo(`/admin/${res.code}`);
  else err.value = res.error;
}
</script>

<template>
  <AdminLogin v-if="!store.admin" />
  <div v-else class="wrap">
    <div class="card wide">
      <h2>Ruangan</h2>
      <p class="muted" style="margin:0">Peserta buka: {{ store.admin.urls.length ? store.admin.urls.join('  atau  ') : origin }}</p>
      <form class="row" @submit.prevent="create">
        <input v-model.trim="name" placeholder="Nama ruangan, mis. Kelas A" maxlength="60" style="flex:1">
        <input v-model.trim="gameNameInput" placeholder="Nama game, mis. Kuis Jaringan Komputer" maxlength="80" required style="flex:1">
        <button>+ Buat ruangan</button>
      </form>
      <p class="error">{{ err }}</p>
    </div>
    <p v-if="!store.rooms.length" class="muted">Belum ada ruangan.</p>
    <NuxtLink v-for="r in store.rooms" :key="r.code" :to="`/admin/${r.code}`" class="card wide room">
      <div class="row spread">
        <div><b>{{ r.name }}</b> <span class="muted">· {{ r.gameName }}</span><div class="muted">{{ PHASE[r.phase] }} · {{ r.total }} soal · {{ r.online }}/{{ r.players }} peserta online</div></div>
        <div class="code">{{ r.code }}</div>
      </div>
    </NuxtLink>
  </div>
</template>

<style scoped>
.room { color: inherit; text-decoration: none; }
.room:hover { outline: 2px solid var(--accent); }
.code { font-size: 32px; }
</style>
