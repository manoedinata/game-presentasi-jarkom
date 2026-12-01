<script setup>
const { store, adminLogin } = useGame();
const pass = ref('');
const err = ref('');
async function submit() { if (!(await adminLogin(pass.value))) err.value = 'Kode salah.'; }
</script>

<template>
  <section v-if="!store.adminPending" class="screen">
    <form class="card" @submit.prevent="submit">
      <h2>Login Admin</h2>
      <label>Kode rahasia admin <input v-model="pass" type="password" inputmode="numeric" autocomplete="off" required></label>
      <p class="error">{{ err }}</p>
      <button>Masuk</button>
    </form>
  </section>
</template>
