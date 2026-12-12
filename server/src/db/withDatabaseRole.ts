import { Pool, type PoolClient } from 'pg';

export type DatabaseRole = 'guest' | 'admin';

const roleStatements: Readonly<Record<DatabaseRole, string>> = {
  guest: 'SET LOCAL ROLE diecut_guest',
  admin: 'SET LOCAL ROLE diecut_admin',
};

let sharedPool: Pool | undefined;

export function getDatabasePool(): Pool {
  if (sharedPool) {
    return sharedPool;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required.');
  }

  sharedPool = new Pool({ connectionString });
  return sharedPool;
}

export async function closeDatabasePool(): Promise<void> {
  if (sharedPool) {
    await sharedPool.end();
    sharedPool = undefined;
  }
}

export async function withDatabaseRole<T>(
  role: DatabaseRole,
  work: (client: PoolClient) => Promise<T>,
  poolOverride?: Pool
): Promise<T> {
  if (role !== 'guest' && role !== 'admin') {
    throw new Error('Unsupported database role.');
  }

  const pool = poolOverride ?? getDatabasePool();
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;
    await client.query(roleStatements[role]);

    const result = await work(client);
    await client.query('COMMIT');
    transactionStarted = false;
    return result;
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    throw error;
  } finally {
    client.release();
  }
}
