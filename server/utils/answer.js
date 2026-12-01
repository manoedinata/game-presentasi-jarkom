// Huruf/angka = kotak isian; karakter lain (spasi, tanda baca) = pemisah tetap.
export const norm = s => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
export const mask = s => String(s).toUpperCase().replace(/[A-Z0-9]/g, '_');
