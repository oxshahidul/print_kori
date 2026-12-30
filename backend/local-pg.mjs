// Local development PostgreSQL (embedded binaries via the embedded-postgres
// devDependency) — no system PostgreSQL install needed on this machine.
// Data persists in backend/.pgdata (git-ignored). Production/live server:
// install real PostgreSQL there and set DATABASE_URL instead (see .env.example).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';

const here = path.dirname(fileURLToPath(import.meta.url));
const databaseDir = path.join(here, '.pgdata');
const port = Number(process.env.LOCAL_PG_PORT || 5432);

const pg = new EmbeddedPostgres({
  databaseDir,
  user: 'printkori',
  password: 'printkori_dev',
  port,
  persistent: true,
});

if (!fs.existsSync(path.join(databaseDir, 'PG_VERSION'))) {
  console.log('Initializing local PostgreSQL data directory (first run only)…');
  await pg.initialise();
}
await pg.start();
try {
  await pg.createDatabase('printkori');
} catch (e) {
  if (!/already exists/i.test(String(e?.message || e))) throw e;
}
console.log(`PrintKori local PostgreSQL ready: postgres://printkori:***@localhost:${port}/printkori`);
console.log('Leave this window open while the backend is running. Ctrl+C to stop.');

const stop = async () => {
  try { await pg.stop(); } catch { /* already stopped */ }
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
setInterval(() => {}, 1000);
