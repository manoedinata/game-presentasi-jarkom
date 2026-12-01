import { fileURLToPath } from 'node:url';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false, // state game datang dari WebSocket, tidak perlu render di server
  css: ['~/assets/style.css'],
  app: { head: { title: 'Cepat-Cepatan Jawab', htmlAttrs: { lang: 'id' } } },
  nitro: {
    experimental: { websocket: true },
    // Di Vercel pakai entry sendiri agar upgrade WebSocket ditangani (lihat server/vercel-entry.mjs).
    ...(process.env.VERCEL || process.env.NITRO_PRESET === 'vercel'
      ? { entry: fileURLToPath(new URL('./server/vercel-entry.mjs', import.meta.url)) }
      : {}),
  },
});
