<script setup>
// Kotak per huruf ala TTS. '_' di mask = kotak isian, karakter lain = pemisah.

const props = defineProps({ mask: { type: String, required: true }, disabled: Boolean });
const emit = defineEmits(['type', 'submit']);

const words = computed(() => {
  let idx = 0;
  return props.mask.split(' ').filter(Boolean).map(w => [...w].map(ch => (ch === '_' ? { box: idx++ } : { sep: ch })));
});
const count = computed(() => props.mask.replace(/[^_]/g, '').length);
const values = ref(Array(count.value).fill(''));
const inputs = [];

const clean = s => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const send = () => emit('type', values.value.map(v => v || ' ').join(''));
const focus = i => inputs[i] && inputs[i].focus();

function onInput(i, e) {
  values.value[i] = clean(e.target.value).slice(-1);
  e.target.value = values.value[i]; // paksa tampilan sama dengan state
  if (values.value[i]) focus(i + 1);
  send();
}
function onKeydown(i, e) {
  if (e.key === 'Enter') { e.preventDefault(); emit('submit'); }
  else if (e.key === 'Backspace' && !values.value[i] && i > 0) { e.preventDefault(); values.value[i - 1] = ''; focus(i - 1); send(); }
  else if (e.key === 'ArrowLeft') focus(i - 1);
  else if (e.key === 'ArrowRight') focus(i + 1);
}
onMounted(() => nextTick(() => focus(0)));
</script>

<template>
  <div class="boxes">
    <div v-for="(w, wi) in words" :key="wi" class="word">
      <template v-for="(c, ci) in w" :key="ci">
        <input v-if="c.sep === undefined" :ref="el => (inputs[c.box] = el)" :value="values[c.box]" :disabled="disabled"
          maxlength="2" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false"
          @input="onInput(c.box, $event)" @keydown="onKeydown(c.box, $event)" @paste.prevent @drop.prevent @copy.prevent @cut.prevent
          @focus="$event.target.select()" />
        <span v-else class="sep">{{ c.sep }}</span>
      </template>
    </div>
  </div>
</template>
