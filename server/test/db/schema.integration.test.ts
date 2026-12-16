import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';

const migrationDirectory = resolve(process.cwd(), 'db/migrations');
const expectedMigrations = [
  '001_core_schema.sql',
  '002_roles_and_access.sql',
  '003_initial_catalogs.sql',
  '004_import_issue_access.sql',
  '005_admin_manual_runs.sql',
  '006_persistent_session_revocation.sql',
  '007_operator_catalog_and_manual_run_rules.sql',
  '008_die_tool_parameters.sql',
  '009_admin_edit_delete_runs.sql',
  '010_ocr_worksheet_import.sql',
  '011_laminated_corrugated_material.sql',
];
const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);

describe('migration bundle', () => {
  it('contains the planned migration files and runner', () => {
    expect(existsSync(migrationDirectory)).toBe(true);
    expect(readdirSync(migrationDirectory).filter((name) => name.endsWith('.sql')).sort()).toEqual(
      expectedMigrations
    );
    expect(existsSync(resolve(process.cwd(), 'server/src/db/migrate.ts'))).toBe(true);
  });
});

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL 17 schema integration', () => {
  let pool: Pool | undefined;
  let firstRun: {
    readonly applied: readonly string[];
    readonly alreadyApplied: readonly string[];
  } | undefined;

  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error('TEST_DATABASE_URL is required for PostgreSQL integration tests.');
    }

    pool = new Pool({ connectionString });
    const versionResult = await pool.query<{ server_version: string }>('SHOW server_version');
    const version = versionResult.rows[0]?.server_version;
    expect(version).toBeDefined();
    expect(Number.parseInt(version?.split('.')[0] ?? '', 10)).toBe(17);

    const { runMigrations } = await import('../../src/db/migrate');
    firstRun = await runMigrations(pool);
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('applies migrations once and records their names', async () => {
    expect([...firstRun!.applied, ...firstRun!.alreadyApplied].sort()).toEqual(expectedMigrations);
    const { rows } = await pool!.query<{ name: string }>(
      'SELECT name FROM public.schema_migrations ORDER BY name'
    );
    expect(rows.map((row) => row.name)).toEqual(expectedMigrations);
  });

  it('creates the schema tables, relational constraints, indexes, and checks', async () => {
    const requiredTables = [
      'processes',
      'machines',
      'operators',
      'materials',
      'import_batches',
      'import_row_issues',
      'production_runs',
      'ocr_scans',
      'schema_migrations',
      'revoked_session_tokens',
    ];
    const tables = await pool!.query<{ tablename: string }>(
      'SELECT tablename FROM pg_tables WHERE schemaname = $1 AND tablename = ANY($2::text[]) ORDER BY tablename',
      ['public', requiredTables]
    );
    expect(tables.rows.map((row) => row.tablename).sort()).toEqual(requiredTables.sort());

    const constraints = await pool!.query<{ contype: string; count: string }>(
      `SELECT contype, count(*)::text AS count
       FROM pg_constraint
       WHERE connamespace = 'public'::regnamespace
       GROUP BY contype`
    );
    const counts = new Map(constraints.rows.map((row) => [row.contype, Number(row.count)]));
    expect(counts.get('f')).toBeGreaterThan(0);
    expect(counts.get('u')).toBeGreaterThan(0);
    expect(counts.get('c')).toBeGreaterThan(0);

    const indexes = await pool!.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'production_runs'"
    );
    expect(indexes.rows.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'production_runs_date_idx',
        'production_runs_machine_date_idx',
        'idx_production_runs_die_number',
      ])
    );

    const dieColumns = await pool!.query<{ column_name: string; is_nullable: string }>(
      `SELECT column_name, is_nullable FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'production_runs'
         AND column_name = ANY($1::text[]) ORDER BY column_name`,
      [['die_complexity', 'die_number']]
    );
    expect(dieColumns.rows).toEqual([
      { column_name: 'die_complexity', is_nullable: 'YES' },
      { column_name: 'die_number', is_nullable: 'YES' },
    ]);

    const dieComplexityConstraint = await pool!.query<{ definition: string }>(
      `SELECT pg_get_constraintdef(oid) AS definition
       FROM pg_constraint
       WHERE conrelid = 'public.production_runs'::regclass
         AND conname = 'production_runs_die_complexity_check'`
    );
    expect(dieComplexityConstraint.rows[0]?.definition).toContain('standard');
    expect(dieComplexityConstraint.rows[0]?.definition).toContain('complex');
  });

  it('keeps historically unknown operator, shift, and die indicators nullable with no defaults', async () => {
    const fields = ['operator_id', 'shift_number', 'is_new_die', 'has_pertinax'];
    const columns = await pool!.query<{
      column_name: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      `SELECT column_name, is_nullable, column_default
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'production_runs'
         AND column_name = ANY($1::text[])
       ORDER BY column_name`,
      [fields]
    );

    expect(columns.rows).toHaveLength(fields.length);
    expect(columns.rows.every((column) => column.is_nullable === 'YES' && column.column_default === null)).toBe(true);
  });

  it('grants administrators a manual-only insert path for production runs', async () => {
    const policy = await pool!.query<{ with_check: string | null }>(
      `SELECT with_check FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'production_runs'
         AND policyname = 'production_runs_admin_insert_manual'`
    );
    const grants = await pool!.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.column_privileges
       WHERE table_schema = 'public' AND table_name = 'production_runs'
         AND grantee = 'diecut_admin' AND privilege_type = 'INSERT'`
    );

    expect(policy.rows[0]?.with_check).toContain('source_type');
    expect(policy.rows[0]?.with_check).toContain('manual');
    expect(grants.rows.map((row) => row.column_name)).toEqual(expect.arrayContaining([
      'process_id', 'machine_id', 'material_id', 'operator_id', 'is_new_die', 'has_pertinax',
      'die_number', 'die_complexity', 'source_type',
    ]));
  });

  it('grants production-run updates and deletes to admins only', async () => {
    const privileges = await pool!.query<{
      admin_update: boolean;
      admin_delete: boolean;
      guest_update: boolean;
      guest_delete: boolean;
    }>(
      `SELECT has_table_privilege('diecut_admin', 'public.production_runs', 'UPDATE') AS admin_update,
              has_table_privilege('diecut_admin', 'public.production_runs', 'DELETE') AS admin_delete,
              has_table_privilege('diecut_guest', 'public.production_runs', 'UPDATE') AS guest_update,
              has_table_privilege('diecut_guest', 'public.production_runs', 'DELETE') AS guest_delete`
    );
    const policies = await pool!.query<{ policyname: string; cmd: string; roles: string[] }>(
      `SELECT policyname, cmd, roles::text[] AS roles FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'production_runs'
         AND policyname IN ('production_runs_admin_update', 'production_runs_admin_delete')`
    );

    expect(privileges.rows[0]).toEqual({
      admin_update: true,
      admin_delete: true,
      guest_update: false,
      guest_delete: false,
    });
    expect(policies.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ policyname: 'production_runs_admin_update', cmd: 'UPDATE', roles: ['diecut_admin'] }),
      expect.objectContaining({ policyname: 'production_runs_admin_delete', cmd: 'DELETE', roles: ['diecut_admin'] }),
    ]));
  });

  it('stores session revocations under admin-only database access', async () => {
    const table = await pool!.query<{ rowsecurity: boolean }>(
      `SELECT c.relrowsecurity AS rowsecurity
       FROM pg_class AS c
       JOIN pg_namespace AS n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relname = 'revoked_session_tokens'`
    );
    const policy = await pool!.query<{ roles: string[] }>(
      `SELECT roles::text[] AS roles FROM pg_policies
       WHERE schemaname = 'public' AND tablename = 'revoked_session_tokens'
         AND policyname = 'revoked_session_tokens_admin_manage'`
    );
    const grants = await pool!.query<{ privilege_type: string }>(
      `SELECT DISTINCT privilege_type FROM information_schema.table_privileges
       WHERE table_schema = 'public' AND table_name = 'revoked_session_tokens'
         AND grantee = 'diecut_admin' ORDER BY privilege_type`
    );

    expect(table.rows[0]?.rowsecurity).toBe(true);
    expect(policy.rows[0]?.roles).toContain('diecut_admin');
    expect(grants.rows.map((row) => row.privilege_type)).toEqual(
      expect.arrayContaining(['SELECT', 'INSERT', 'DELETE'])
    );
  });

  it('seeds unique initial process, machine, and operator codes', async () => {
    const processes = await pool!.query<{ code: string }>(
      'SELECT code FROM public.processes ORDER BY code'
    );
    expect(processes.rows.map((row) => row.code)).toContain('die_cutting');

    const machines = await pool!.query<{ name: string }>(
      `SELECT m.name FROM public.machines m
       JOIN public.processes p ON p.id = m.process_id
       WHERE p.code = 'die_cutting' ORDER BY name`
    );
    expect(machines.rows.map((row) => row.name)).toEqual(
      expect.arrayContaining(['SH-1060SE', 'МТ', 'ГТ'])
    );

    const operators = await pool!.query<{ code: string; count: string }>(
      'SELECT code, count(*) OVER (PARTITION BY code)::text AS count FROM public.operators WHERE is_active ORDER BY code'
    );
    expect(operators.rows.map((row) => row.code)).toEqual(['Г.И.', 'С.Г.']);
    expect(operators.rows.every((row) => Number(row.count) === 1)).toBe(true);
    const oldOperatorReferences = await pool!.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.production_runs AS run
       JOIN public.operators AS operator ON operator.id = run.operator_id
       WHERE operator.code IN ('С.А.', 'А.И.')`
    );
    expect(oldOperatorReferences.rows[0]?.count).toBe('0');
  });

  it('осигурява един материал „Велпапе каширано“ за бланката V2', async () => {
    const { rows } = await pool!.query(
      'SELECT name FROM public.materials WHERE normalized_name = lower($1)',
      ['Велпапе каширано']
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].name.toLowerCase()).toBe('велпапе каширано');
  });

  it('leaves a second migration run as a no-op', async () => {
    const { runMigrations } = await import('../../src/db/migrate');
    const secondRun = await runMigrations(pool!);

    expect(secondRun.applied).toEqual([]);
  });
});
