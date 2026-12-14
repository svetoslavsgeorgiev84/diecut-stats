import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool, type PoolClient } from 'pg';
import { withDatabaseRole } from '../../src/db/withDatabaseRole';

function makePoolForUnitTest() {
  const statements: string[] = [];
  const query = vi.fn(async (statement: string) => {
    statements.push(statement);
    return { rows: [] };
  });
  const client = {
    query,
    release: vi.fn(),
  } as unknown as PoolClient;
  const pool = {
    connect: vi.fn(async () => client),
  } as unknown as Pool;
  return { pool, client, statements };
}

describe('transaction-scoped database role binding', () => {
  it('sets only the allowlisted guest role locally and commits the transaction', async () => {
    const { pool, client, statements } = makePoolForUnitTest();
    const result = await withDatabaseRole('guest', async () => 'guest-result', pool);

    expect(result).toBe('guest-result');
    expect(statements).toEqual(['BEGIN', 'SET LOCAL ROLE diecut_guest', 'COMMIT']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('uses the fixed admin role statement without interpolating role input', async () => {
    const { pool, statements } = makePoolForUnitTest();

    await withDatabaseRole('admin', async () => undefined, pool);

    expect(statements).toEqual(['BEGIN', 'SET LOCAL ROLE diecut_admin', 'COMMIT']);
  });

  it('rolls back and releases the client when work fails', async () => {
    const { pool, client, statements } = makePoolForUnitTest();

    await expect(
      withDatabaseRole('guest', async () => {
        throw new Error('work failed');
      }, pool)
    ).rejects.toThrow('work failed');

    expect(statements).toEqual(['BEGIN', 'SET LOCAL ROLE diecut_guest', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('rejects a role outside the fixed allowlist before acquiring a pooled client', async () => {
    const { pool } = makePoolForUnitTest();

    await expect(
      withDatabaseRole('owner' as 'guest' | 'admin', async () => undefined, pool)
    ).rejects.toThrow('Unsupported database role.');

    expect(pool.connect).not.toHaveBeenCalled();
  });
});

const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL guest/admin access integration', () => {
  let pool: Pool | undefined;
  let productionRunId: string;
  let mutationRunId: string | undefined;

  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error('TEST_DATABASE_URL is required for PostgreSQL integration tests.');
    }

    pool = new Pool({ connectionString, max: 1 });
    const versionResult = await pool.query<{ server_version: string }>('SHOW server_version');
    const version = versionResult.rows[0]?.server_version;
    expect(version).toBeDefined();
    expect(Number.parseInt(version?.split('.')[0] ?? '', 10)).toBe(17);

    const { runMigrations } = await import('../../src/db/migrate');
    await runMigrations(pool);

    const catalog = await pool.query<{ process_id: string; machine_id: string }>(
      `SELECT process.id AS process_id, machine.id AS machine_id
       FROM public.processes AS process
       JOIN public.machines AS machine ON machine.process_id = process.id
       WHERE process.code = 'die_cutting' AND machine.name = 'SH-1060SE'`
    );
    const dieCutting = catalog.rows[0];
    if (!dieCutting) {
      throw new Error('Initial die-cutting catalog is missing.');
    }

    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO public.production_runs (
         process_id, machine_id, production_date, raw_date, run_number, order_number,
         die_number, die_complexity,
         sheets, run_duration_hours, reported_duration_hours, items_per_sheet,
         is_setup_only, source_type
       ) VALUES ($1, $2, DATE '2026-03-16', '16.03.2026', 'ACCESS-TEST', 'ADMIN-ONLY-ORDER',
         '4128', 'complex', 1200, 1, 1.25, 4, false, 'manual')
       RETURNING id`,
      [dieCutting.process_id, dieCutting.machine_id]
    );
    productionRunId = inserted.rows[0]!.id;
  });

  afterAll(async () => {
    if (pool && (productionRunId || mutationRunId)) {
      await pool.query('DELETE FROM public.production_runs WHERE id = ANY($1::uuid[])', [
        [productionRunId, mutationRunId].filter((id): id is string => id !== undefined),
      ]);
    }
    await pool?.end();
  });

  it('applies the administrator mutation migration exactly once', async () => {
    const result = await pool!.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.schema_migrations
       WHERE name = '009_admin_edit_delete_runs.sql'`
    );

    expect(result.rows[0]?.count).toBe('1');
  });

  it('allows guest analytics and returns a JSON projection with no order number', async () => {
    const result = await withDatabaseRole(
      'guest',
      (client) =>
        client.query<{ run: Record<string, unknown> }>(
          `SELECT to_jsonb(run) AS run FROM public.guest_production_runs AS run WHERE id = $1`,
          [productionRunId]
        ),
      pool!
    );

    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.run).toHaveProperty('sheets', 1200);
    expect(result.rows[0]?.run).toHaveProperty('die_number', '4128');
    expect(result.rows[0]?.run).toHaveProperty('die_complexity', 'complex');
    expect(result.rows[0]?.run).not.toHaveProperty('order_number');
  });

  it('denies a guest direct SQL read of the protected base-table column', async () => {
    await expect(
      withDatabaseRole(
        'guest',
        (client) =>
          client.query('SELECT order_number FROM public.production_runs WHERE id = $1', [productionRunId]),
        pool!
      )
    ).rejects.toThrow(/permission denied/i);
  });

  it('allows admins to read order numbers through the admin projection', async () => {
    const result = await withDatabaseRole(
      'admin',
      (client) =>
          client.query<{ order_number: string | null; die_number: string | null; die_complexity: string | null }>(
          'SELECT order_number, die_number, die_complexity FROM public.admin_production_runs WHERE id = $1',
          [productionRunId]
        ),
      pool!
    );

    expect(result.rows[0]?.order_number).toBe('ADMIN-ONLY-ORDER');
    expect(result.rows[0]?.die_number).toBe('4128');
    expect(result.rows[0]?.die_complexity).toBe('complex');
  });

  it('resets role state between transactions on a one-connection pool', async () => {
    const firstGuest = await withDatabaseRole(
      'guest',
      async (client) => (await client.query<{ role: string; pid: number }>(
        'SELECT current_user AS role, pg_backend_pid() AS pid'
      )).rows[0],
      pool!
    );
    const admin = await withDatabaseRole(
      'admin',
      async (client) => (await client.query<{ role: string; pid: number }>(
        'SELECT current_user AS role, pg_backend_pid() AS pid'
      )).rows[0],
      pool!
    );
    const secondGuest = await withDatabaseRole(
      'guest',
      async (client) => (await client.query<{ role: string; pid: number }>(
        'SELECT current_user AS role, pg_backend_pid() AS pid'
      )).rows[0],
      pool!
    );
    const outsideTransaction = await pool!.query<{ role: string; pid: number }>(
      'SELECT current_user AS role, pg_backend_pid() AS pid'
    );

    expect(firstGuest?.role).toBe('diecut_guest');
    expect(admin?.role).toBe('diecut_admin');
    expect(secondGuest?.role).toBe('diecut_guest');
    expect(new Set([firstGuest?.pid, admin?.pid, secondGuest?.pid, outsideTransaction.rows[0]?.pid]).size).toBe(1);
    expect(outsideTransaction.rows[0]?.role).not.toBe('diecut_guest');
    expect(outsideTransaction.rows[0]?.role).not.toBe('diecut_admin');
  });

  it('allows administrator updates and deletes while denying guest writes at PostgreSQL level', async () => {
    const inserted = await pool!.query<{ id: string }>(
      `INSERT INTO public.production_runs (
         process_id, machine_id, production_date, raw_date, run_number,
         reported_run_count, sheets, is_setup_only, source_type
       ) SELECT process.id, machine.id, DATE '2026-03-17', '2026-03-17', 'ACCESS-MUTATION',
                1, 1200, false, 'manual'
         FROM public.processes AS process
         JOIN public.machines AS machine ON machine.process_id = process.id
         WHERE process.code = 'die_cutting' AND machine.name = 'SH-1060SE'
       RETURNING id::text AS id`
    );
    mutationRunId = inserted.rows[0]?.id;
    if (!mutationRunId) throw new Error('Could not create the PostgreSQL mutation test run.');

    await expect(withDatabaseRole(
      'guest',
      (client) => client.query(
        'UPDATE public.production_runs SET notes = $2 WHERE id = $1',
        [mutationRunId, 'guest edit']
      ),
      pool!
    )).rejects.toThrow(/permission denied/i);
    await expect(withDatabaseRole(
      'guest',
      (client) => client.query('DELETE FROM public.production_runs WHERE id = $1', [mutationRunId]),
      pool!
    )).rejects.toThrow(/permission denied/i);

    const updated = await withDatabaseRole(
      'admin',
      (client) => client.query<{ id: string }>(
        'UPDATE public.production_runs SET notes = $2 WHERE id = $1 RETURNING id::text AS id',
        [mutationRunId, 'admin edit']
      ),
      pool!
    );
    const deleted = await withDatabaseRole(
      'admin',
      (client) => client.query<{ id: string }>(
        'DELETE FROM public.production_runs WHERE id = $1 RETURNING id::text AS id',
        [mutationRunId]
      ),
      pool!
    );

    expect(updated.rows).toHaveLength(1);
    expect(deleted.rows).toHaveLength(1);
  });
});
