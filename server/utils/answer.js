// Huruf/angka = kotak isian; karakter lain (spasi, tanda baca) = pemisah tetap.
export const norm = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const mask = s => String(s).toUpperCase().replace(/[A-Z0-9]/g, '_');

// Nilai rekap: 3 teratas (urutan leaderboard) dapat 100; sisanya 90–95 sebanding poin terhadap poin tertinggi di antara mereka.
export function grades(ranked) {
  const max = Math.max(0, ...ranked.slice(3).map(r => r.score));
  return ranked.map((r, i) => ({ ...r, nilai: i < 3 ? 100 : 90 + (max ? Math.round(5 * r.score / max) : 0) }));
}
