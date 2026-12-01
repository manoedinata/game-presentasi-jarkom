export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  ssr: false, // state game datang dari WebSocket, tidak perlu render di server
  css: ['~/assets/style.css'],
  app: { head: { title: 'Cepat-Cepatan Jawab', htmlAttrs: { lang: 'id' } } },
  nitro: { experimental: { websocket: true } },
});
