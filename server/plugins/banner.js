import { lanUrls } from '../utils/game.js';

export default defineNitroPlugin(() => {
  lanUrls().forEach(u => console.log(`Peserta buka: ${u}   ·   Admin: ${u}/admin`));
});
