import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolClient } from 'pg';
import { loadProjectEnvFiles } from '../config/loadEnv.ts';

loadProjectEnvFiles();

export interface MigrationRunResult {
  readonly serverVersion: string;
  readonly applied: readonly string[];
  readonly alreadyApplied: readonly string[];
}

const migrationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '../../../db/migrations');
const migrationLockId = 1145324372;

function checksum(source: string): string {
  return createHash('sha256').update(source, 'utf8').digest('hex');
}

async function assertPostgres17(client: PoolClient): Promise<string> {
  const result = await client.query<{ server_version: string }>('SHOW server_version');
  const serverVersion = result.rows[0]?.server_version;
  const majorVersion = Number.parseInt(serverVersion?.split('.')[0] ?? '', 10);
  if (!serverVersion || majorVersion !== 17) {
    throw new Error(`PostgreSQL 17 is required; connected server reports ${serverVersion ?? 'unknown'}.`);
  }
  return serverVersion;
}

async function applyOneMigration(
  client: PoolClient,
  name: string,
  source: string,
  sourceChecksum: string
): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query(source);
    await client.query(
      'INSERT INTO public.schema_migrations (name, checksum) VALUES ($1, $2)',
      [name, sourceChecksum]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function runMigrations(
  pool: Pool,
  directory = migrationDirectory
): Promise<MigrationRunResult> {
  const client = await pool.connect();
  let lockHeld = false;
  try {
    const serverVersion = await assertPostgres17(client);
    await client.query('SELECT pg_advisory_lock($1)', [migrationLockId]);
    lockHeld = true;

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        name text PRIMARY KEY,
        checksum text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    const files = (await readdir(directory))
      .filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name))
      .sort();
    const history = await client.query<{ name: string; checksum: string }>(
      'SELECT name, checksum FROM public.schema_migrations ORDER BY name'
    );
    const appliedByName = new Map(history.rows.map((row) => [row.name, row.checksum]));
    const applied: string[] = [];
    const alreadyApplied: string[] = [];

    for (const name of files) {
      const source = await readFile(resolve(directory, name), 'utf8');
      const sourceChecksum = checksum(source);
      const existingChecksum = appliedByName.get(name);
      if (existingChecksum !== undefined) {
        if (existingChecksum !== sourceChecksum) {
          throw new Error(`Applied migration ${name} has changed; create a new migration instead.`);
        }
        alreadyApplied.push(name);
        continue;
      }

      await applyOneMigration(client, name, source, sourceChecksum);
      appliedByName.set(name, sourceChecksum);
      applied.push(name);
    }

    return { serverVersion, applied, alreadyApplied };
  } finally {
    if (lockHeld) {
      await client.query('SELECT pg_advisory_unlock($1)', [migrationLockId]);
    }
    client.release();
  }
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required.');
  }

  const pool = new Pool({ connectionString });
  try {
    const result = await runMigrations(pool);
    if (result.applied.length === 0) {
      console.log(`PostgreSQL ${result.serverVersion} confirmed; no pending migrations.`);
    } else {
      console.log(`PostgreSQL ${result.serverVersion}; applied: ${result.applied.join(', ')}`);
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Migration failed.');
    process.exitCode = 1;
  });
}
