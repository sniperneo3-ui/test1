import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

const migrations = [
  { version: '001', filename: '001_init.sql' },
  { version: '002', filename: '002_match_lifecycle.sql' }
];
const requiredTables = [
  'players',
  'economy_ledger',
  'duel_rounds',
  'answer_submissions',
  'otp_challenges',
  'avatar_items',
  'player_avatars',
  'inbox',
  'game_matches',
  'match_participants',
  'match_actions',
  'match_reactions'
];
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL must be configured.');

const pool = new Pool({
  connectionString: databaseUrl,
  max: 1,
  connectionTimeoutMillis: 10_000
});

try {
  const client = await pool.connect();
  let lockAcquired = false;
  try {
    await client.query('SELECT 1');
    await client.query('SELECT pg_advisory_lock($1)', [2026122801]);
    lockAcquired = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS trivia_duel_schema_migrations (
        version text PRIMARY KEY,
        filename text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    for (const migration of migrations) {
      const sql = await readFile(new URL(`../migrations/${migration.filename}`, import.meta.url), 'utf8');
      await client.query('BEGIN');
      try {
        const applied = await client.query(
          'SELECT 1 FROM trivia_duel_schema_migrations WHERE version = $1',
          [migration.version]
        );
        if (applied.rowCount === 0) {
          await client.query(sql);
          await client.query(
            'INSERT INTO trivia_duel_schema_migrations (version, filename) VALUES ($1, $2)',
            [migration.version, migration.filename]
          );
          console.log(`Applied migration ${migration.filename}`);
        } else {
          console.log(`Already applied: ${migration.filename}`);
        }
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }

    const tables = await client.query(
      'SELECT table_name FROM information_schema.tables WHERE table_schema = $1 AND table_name = ANY($2::text[])',
      ['public', requiredTables]
    );
    const present = new Set(tables.rows.map(({ table_name }) => table_name));
    const missing = requiredTables.filter((table) => !present.has(table));
    if (missing.length) throw new Error(`Database schema is incomplete; missing tables: ${missing.join(', ')}`);
    console.log(`Database smoke check passed (${requiredTables.length} required tables).`);
  } finally {
    if (lockAcquired) await client.query('SELECT pg_advisory_unlock($1)', [2026122801]);
    client.release();
  }
} finally {
  await pool.end();
}

const healthUrl = process.env.API_HEALTH_URL;
if (healthUrl) {
  const response = await fetch(healthUrl, { signal: AbortSignal.timeout(10_000) });
  const health = await response.json();
  if (!response.ok || health.ok !== true || health.db !== 'ok' || !Number.isFinite(Date.parse(health.serverTimeUtc))) {
    throw new Error(`API health check failed (${response.status}): ${JSON.stringify(health)}`);
  }
  console.log(`API health check passed: ${healthUrl}`);
} else {
  console.log('API health check skipped; set API_HEALTH_URL to verify the running service.');
}
