import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { createPostgresSessionRevocationStore } from '../../src/repositories/sessionRevocations';

const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL session revocation repository', () => {
  let pool: Pool | undefined;
  const hashes: string[] = [];

  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) throw new Error('TEST_DATABASE_URL is required for repository integration tests.');
    pool = new Pool({ connectionString });
    const { runMigrations } = await import('../../src/db/migrate');
    await runMigrations(pool);
  });

  afterAll(async () => {
    if (pool && hashes.length > 0) {
      await pool.query(
        'DELETE FROM public.revoked_session_tokens WHERE token_hash = ANY($1::text[])',
        [hashes]
      );
    }
    await pool?.end();
  });

  it('shares revocation state across independent repository instances', async () => {
    const tokenHash = createHash('sha256').update(randomUUID()).digest('hex');
    hashes.push(tokenHash);
    const firstInstance = createPostgresSessionRevocationStore(pool!);
    const secondInstance = createPostgresSessionRevocationStore(pool!);

    expect(await secondInstance.isRevoked(tokenHash)).toBe(false);
    await firstInstance.revoke(tokenHash, new Date(Date.now() + 60_000).toISOString());
    await firstInstance.revoke(tokenHash, new Date(Date.now() + 60_000).toISOString());

    expect(await secondInstance.isRevoked(tokenHash)).toBe(true);
  });
});
