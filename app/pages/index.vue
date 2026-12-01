<script setup>
const { store, join, checkRoom, setPendingRoom, adminLogin } = useGame();
const code = ref('');
const form = reactive({ name: '', nrp: '', group: '' });
const busy = ref(false);

async function submitCode() {
  busy.value = true;
  const c = code.value.trim();
  // Kode ruangan 4 digit; selain itu dicoba sebagai kode rahasia admin.
  if (/^\d{4}$/.test(c)) await checkRoom(c);
  else if (await adminLogin(c)) await navigateTo('/admin');
  else store.joinError = 'Kode ruangan tidak ditemukan.';
  busy.value = false;
}
async function submitJoin() {
  busy.value = true;
  await join({ code: store.pendingRoom.code, ...form });
  busy.value = false;
}
function back() { setPendingRoom(null); store.joinError = ''; }
</script>

<template>
  <!-- Sudah pernah masuk: tunggu masuk ulang otomatis, tanpa menampilkan form. -->
  <section v-if="!store.me" class="screen">
    <h1>{{ store.pendingRoom ? store.pendingRoom.gameName : 'Masuk Ruangan' }}</h1>

    <!-- Langkah 1: kode ruangan -->
    <form v-if="!store.pendingRoom" class="card" @submit.prevent="submitCode">
      <label>Kode ruangan
        <input v-model.trim="code" inputmode="numeric" autocomplete="off" maxlength="10" class="code-input" autofocus required>
      </label>
      <p class="error">{{ store.joinError }}</p>
      <button :disabled="busy">Lanjut</button>
    </form>

    <!-- Langkah 2: identitas peserta -->
    <div v-else class="overlay">
      <form class="popup card" @submit.prevent="submitJoin">
        <h2>{{ store.pendingRoom.gameName }}</h2>
        <p class="muted" style="margin:0">Ruangan {{ store.pendingRoom.code }}</p>
        <p v-if="store.pendingRoom.started" class="muted" style="margin:0">Game sudah dimulai: hanya peserta yang sudah terdaftar yang bisa masuk lagi.</p>
        <label>Nama <input v-model.trim="form.name" maxlength="40" autofocus required></label>
        <label>NRP <input v-model.trim="form.nrp" inputmode="numeric" pattern="\d+" maxlength="20" required></label>
        <label>Nomor kelompok <input v-model.trim="form.group" maxlength="10" required></label>
        <p class="error">{{ store.joinError }}</p>
        <div class="row">
          <button type="button" class="secondary" @click="back">Ganti kode</button>
          <button :disabled="busy" style="flex:1">Masuk</button>
        </div>
      </form>
    </div>
  </section>
</template>

<style scoped>
.code-input { font-size: 32px; text-align: center; letter-spacing: 10px; font-weight: 800; }
.popup.card { text-align: left; }
</style>
