import { ensureReady, lanUrls } from '../utils/game.js';

export default defineNitroPlugin(() => {
  if (!process.env.DATABASE_URL) console.warn('PERINGATAN: DATABASE_URL belum di-set — game tidak akan jalan.');
  // Jalankan migrasi database + listener saat app start (bukan menunggu pesan pertama).
  else ensureReady().catch(e => console.error(e.message));
  lanUrls().forEach(u => console.log(`Peserta buka: ${u}   ·   Admin: ${u}/admin`));
});
