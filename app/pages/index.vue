<script setup>
const { store, join } = useGame();
const form = reactive({ code: '', name: '', nrp: '', group: '' });
</script>

<template>
  <section class="screen">
    <h1>Cepat-Cepatan Jawab</h1>
    <form class="card" @submit.prevent="join({ ...form })">
      <label>Kode ruangan <input v-model.trim="form.code" inputmode="numeric" autocomplete="off" required></label>
      <label>Nama <input v-model.trim="form.name" maxlength="40" required></label>
      <label>NRP <input v-model.trim="form.nrp" inputmode="numeric" pattern="\d+" maxlength="20" required></label>
      <label>Nomor kelompok <input v-model.trim="form.group" maxlength="10" required></label>
      <p class="error">{{ store.joinError }}</p>
      <button>Masuk</button>
    </form>
  </section>
</template>
