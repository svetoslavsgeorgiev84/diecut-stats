import type { Pool } from 'pg';
import type { SessionRevocationStore } from '../auth/sessionStore.ts';
import { getDatabasePool, withDatabaseRole } from '../db/withDatabaseRole.ts';

export function createPostgresSessionRevocationStore(
  poolOverride?: Pool
): SessionRevocationStore {
  const pool = poolOverride ?? getDatabasePool();
  return {
    async isRevoked(tokenHash) {
      const result = await withDatabaseRole('admin', (client) =>
        client.query(
          'SELECT 1 FROM public.revoked_session_tokens WHERE token_hash = $1 AND expires_at > now()',
          [tokenHash]
        ),
      pool);
      return result.rowCount !== 0;
    },
    async revoke(tokenHash, expiresAt) {
      await withDatabaseRole('admin', async (client) => {
        await client.query('DELETE FROM public.revoked_session_tokens WHERE expires_at <= now()');
        await client.query(
          `INSERT INTO public.revoked_session_tokens (token_hash, expires_at)
           VALUES ($1, $2::timestamptz)
           ON CONFLICT (token_hash) DO NOTHING`,
          [tokenHash, expiresAt]
        );
      }, pool);
    },
  };
}
