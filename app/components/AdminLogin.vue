<script setup>
const { adminLogin } = useGame();
const pass = ref('');
const err = ref('');
async function submit() { if (!(await adminLogin(pass.value))) err.value = 'Password salah.'; }
</script>

<template>
  <section class="screen">
    <form class="card" @submit.prevent="submit">
      <h2>Login Admin</h2>
      <label>Password <input v-model="pass" type="password" required></label>
      <p class="error">{{ err }}</p>
      <button>Masuk</button>
    </form>
  </section>
</template>
