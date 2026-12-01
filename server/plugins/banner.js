import { lanUrls } from '../utils/game.js';

export default defineNitroPlugin(() => {
  if (!process.env.DATABASE_URL) console.warn('PERINGATAN: DATABASE_URL belum di-set — game tidak akan jalan.');
  lanUrls().forEach(u => console.log(`Peserta buka: ${u}   ·   Admin: ${u}/admin`));
});
