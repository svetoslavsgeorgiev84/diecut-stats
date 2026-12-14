import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import {
  backfillOperatorShifts,
  parseBackfillArgs,
  shiftNumberForDate,
} from './backfill-operator-shifts.ts';

describe('изчисляване на смяната спрямо ISO седмицата', () => {
  it.each([
    ['2026-12-14', 1],
    ['2026-12-20', 1],
    ['2026-12-21', 2],
    ['2026-12-07', 2],
    ['2026-11-30', 1],
    ['2025-12-29', 1],
    ['2026-01-05', 2],
  ] as const)('за %s връща смяна %i', (dateIso, expectedShift) => {
    expect(shiftNumberForDate(dateIso)).toBe(expectedShift);
  });

  it('отхвърля невалидна дата', () => {
    expect(() => shiftNumberForDate('2026-02-30')).toThrow('INVALID_RUN_DATE');
  });
});

describe('аргументи на CLI за backfill', () => {
  it('разпознава --dry-run и отхвърля други аргументи', () => {
    expect(parseBackfillArgs(['--dry-run'])).toEqual({ dryRun: true });
    expect(parseBackfillArgs([])).toEqual({ dryRun: false });
    expect(() => parseBackfillArgs(['--unknown'])).toThrow('UNSUPPORTED_ARGUMENT');
    expect(() => parseBackfillArgs(['--dry-run', '--dry-run'])).toThrow('UNSUPPORTED_ARGUMENT');
  });
});

const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL backfill integration', () => {
  let pool: Pool | undefined;
  let fixtureRunIds: string[] = [];
  let targetOperatorId = '';
  let otherOperatorId = '';

  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) {
      throw new Error('TEST_DATABASE_URL е необходим за интеграционния тест.');
    }

    pool = new Pool({ connectionString, max: 1 });
    const version = await pool.query<{ server_version: string }>('SHOW server_version');
    expect(Number.parseInt(version.rows[0]?.server_version.split('.')[0] ?? '', 10)).toBe(17);
    const { runMigrations } = await import('../server/src/db/migrate.ts');
    await runMigrations(pool);

    const operators = await pool.query<{ code: string; id: string }>(
      `SELECT code, id::text AS id
       FROM public.operators
       WHERE code IN ('С.Г.', 'Г.И.')`
    );
    targetOperatorId = operators.rows.find((operator) => operator.code === 'С.Г.')?.id ?? '';
    otherOperatorId = operators.rows.find((operator) => operator.code === 'Г.И.')?.id ?? '';
    if (!targetOperatorId || !otherOperatorId) {
      throw new Error('Липсва оператор от тестовия каталог.');
    }

    const catalog = await pool.query<{ process_id: string; machine_id: string }>(
      `SELECT process.id::text AS process_id, machine.id::text AS machine_id
       FROM public.processes AS process
       JOIN public.machines AS machine ON machine.process_id = process.id
       WHERE process.code = 'die_cutting' AND machine.name = 'SH-1060SE'`
    );
    const dieCutting = catalog.rows[0];
    if (!dieCutting) {
      throw new Error('Липсва началният каталог на щанцоването.');
    }

    fixtureRunIds = Array.from({ length: 5 }, () => randomUUID());
    await pool.query(
      `INSERT INTO public.production_runs (
         id, process_id, machine_id, operator_id, production_date, shift_number, source_type
       ) VALUES
         ($1, $6, $7, NULL, DATE '2026-12-14', NULL, 'manual'),
         ($2, $6, $7, $8, DATE '2026-12-21', NULL, 'manual'),
         ($3, $6, $7, NULL, DATE '2026-12-21', 1, 'manual'),
         ($4, $6, $7, NULL, NULL, NULL, 'manual'),
         ($5, $6, $7, $8, DATE '2026-12-14', 2, 'manual')`,
      [...fixtureRunIds, dieCutting.process_id, dieCutting.machine_id, otherOperatorId]
    );
  });

  afterAll(async () => {
    if (pool && fixtureRunIds.length > 0) {
      await pool.query('DELETE FROM public.production_runs WHERE id = ANY($1::uuid[])', [fixtureRunIds]);
    }
    await pool?.end();
  });

  it('отменя dry-run и обновява само NULL полетата в обхванатите редове', async () => {
    const activePool = pool;
    if (!activePool) {
      throw new Error('PostgreSQL тестовата връзка не е инициализирана.');
    }

    const dryRunArgs = parseBackfillArgs(['--dry-run']);
    const preview = await backfillOperatorShifts(activePool, {
      ...dryRunArgs,
      runIds: fixtureRunIds,
    });
    expect(preview).toEqual({
      dryRun: true,
      operatorUpdatedRows: 3,
      shiftUpdatedRows: 2,
      weeks: [
        { isoWeek: '2026-W51', shiftNumber: 1, updatedRows: 1 },
        { isoWeek: '2026-W52', shiftNumber: 2, updatedRows: 1 },
      ],
    });

    const afterDryRun = await activePool.query<{
      id: string;
      operator_id: string | null;
      shift_number: number | null;
    }>(
      `SELECT id::text AS id, operator_id::text AS operator_id, shift_number
       FROM public.production_runs
       WHERE id = ANY($1::uuid[])
       ORDER BY id`,
      [fixtureRunIds]
    );
    expect(afterDryRun.rows.filter((run) => run.operator_id === targetOperatorId)).toHaveLength(0);
    expect(afterDryRun.rows.filter((run) => run.shift_number !== null)).toHaveLength(2);

    const committed = await backfillOperatorShifts(activePool, {
      dryRun: false,
      runIds: fixtureRunIds,
    });
    expect(committed).toEqual({ ...preview, dryRun: false });

    const persisted = await activePool.query<{
      id: string;
      operator_id: string | null;
      shift_number: number | null;
    }>(
      `SELECT id::text AS id, operator_id::text AS operator_id, shift_number
       FROM public.production_runs
       WHERE id = ANY($1::uuid[])`,
      [fixtureRunIds]
    );
    const byId = new Map(persisted.rows.map((run) => [run.id, run]));
    expect(byId.get(fixtureRunIds[0] ?? '')).toEqual({
      id: fixtureRunIds[0],
      operator_id: targetOperatorId,
      shift_number: 1,
    });
    expect(byId.get(fixtureRunIds[1] ?? '')).toEqual({
      id: fixtureRunIds[1],
      operator_id: otherOperatorId,
      shift_number: 2,
    });
    expect(byId.get(fixtureRunIds[2] ?? '')).toEqual({
      id: fixtureRunIds[2],
      operator_id: targetOperatorId,
      shift_number: 1,
    });
    expect(byId.get(fixtureRunIds[3] ?? '')).toEqual({
      id: fixtureRunIds[3],
      operator_id: targetOperatorId,
      shift_number: null,
    });
    expect(byId.get(fixtureRunIds[4] ?? '')).toEqual({
      id: fixtureRunIds[4],
      operator_id: otherOperatorId,
      shift_number: 2,
    });
  });
});
