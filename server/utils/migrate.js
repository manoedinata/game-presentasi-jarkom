// Runner migrasi sederhana ala Prisma: file server/assets/migrations/NNN_nama.sql dijalankan berurutan
// satu kali saja (tercatat di schema_migrations), dalam satu transaksi + advisory lock
// supaya aman walau banyak instance start bersamaan. File migrasi lama jangan diubah; buat file baru.
export async function migrate(pool) {
  const assets = useStorage('assets:server');
  const keys = (await assets.getKeys('migrations')).filter(k => k.endsWith('.sql')).sort();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(424242)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      id text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const done = new Set((await client.query('SELECT id FROM schema_migrations')).rows.map(r => r.id));
    for (const key of keys) {
      const id = key.split(':').pop();
      if (done.has(id)) continue;
      const raw = await assets.getItemRaw(key);
      await client.query(typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8'));
      await client.query('INSERT INTO schema_migrations (id) VALUES ($1)', [id]);
      console.log(`Migrasi diterapkan: ${id}`);
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw new Error(`Migrasi gagal: ${e.message}`);
  } finally {
    client.release();
  }
}
