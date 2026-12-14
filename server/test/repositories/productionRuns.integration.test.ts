import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { createManualProductionRun, createProductionRuns, deleteProductionRun, listProductionRuns, updateProductionRun, type ParsedProductionRow } from '../../src/repositories/productionRuns';
import { listCatalogs } from '../../src/repositories/catalogs';
import type { ManualProductionRunInput, NormalizedProductionRecord } from '../../../src/types/production';
import type { UpdateProductionRunInput } from '../../src/types/api';

const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL production-run repository integration', () => {
  let pool: Pool | undefined;
  let processId: string;
  let machineId: string;
  let materialId: string;
  let batchId: string;
  let manualRunId: string | undefined;

  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) throw new Error('TEST_DATABASE_URL is required for repository integration tests.');
    pool = new Pool({ connectionString });
    const version = await pool.query<{ server_version: string }>('SHOW server_version');
    expect(Number.parseInt(version.rows[0]?.server_version.split('.')[0] ?? '', 10)).toBe(17);
    const { runMigrations } = await import('../../src/db/migrate');
    await runMigrations(pool);

    const catalog = await pool.query<{ process_id: string; machine_id: string }>(
      `SELECT process.id AS process_id, machine.id AS machine_id
       FROM public.processes AS process
       JOIN public.machines AS machine ON machine.process_id = process.id
       WHERE process.code = 'die_cutting' AND machine.name = 'SH-1060SE'`
    );
    processId = catalog.rows[0]!.process_id;
    machineId = catalog.rows[0]!.machine_id;
    const materialName = `repository-test-${randomUUID()}`;
    const material = await pool.query<{ id: string }>(
      'INSERT INTO public.materials (name) VALUES ($1) RETURNING id',
      [materialName]
    );
    materialId = material.rows[0]!.id;

    const batch = await pool.query<{ id: string }>(
      `INSERT INTO public.import_batches (source_filename, source_sha256, parsed_row_count, inserted_row_count)
       VALUES ('repository-integration.csv', $1, 4, 4) RETURNING id`,
      [randomUUID().replaceAll('-', '').padEnd(64, '0')]
    );
    batchId = batch.rows[0]!.id;

    await pool.query(
      `INSERT INTO public.production_runs (
         process_id, machine_id, material_id, production_date, raw_date, run_number,
         reported_run_count, order_number, sheets, run_duration_hours, reported_duration_hours,
         items_per_sheet, is_setup_only, is_new_die, has_pertinax, source_row_number, import_batch_id
       ) VALUES
         ($1, $2, $3, DATE '2026-03-16', '2026-03-16', 'RUN-ALPHA', 3, 'REPO-ORDER-ALPHA', 100, 1, 1.5, 2, false, true, false, 901, $4),
         ($1, $2, $3, DATE '2026-03-17', '2026-03-17', 'RUN-BETA', 4, 'REPO-ORDER-BETA', 200, 2, 2.5, 4, false, false, true, 902, $4),
         ($1, $2, NULL, NULL, '31/02/2026', 'RUN-INVALID-DATE', 1, 'REPO-ORDER-INVALID', 50, 0.5, 0.75, 1, false, NULL, NULL, 903, $4),
         ($1, $2, $3, DATE '2026-03-18', '2026-03-18', 'RUN-SETUP', 1, 'REPO-ORDER-SETUP', NULL, NULL, 0.5, NULL, true, NULL, NULL, 904, $4)`,
      [processId, machineId, materialId, batchId]
    );
    await pool.query(
      `INSERT INTO public.import_row_issues (import_batch_id, source_row_number, column_key, raw_value, reason_code)
       VALUES ($1, 903, 'date', '31/02/2026', 'INVALID_DATE')`,
      [batchId]
    );
  });

  afterAll(async () => {
    if (pool && manualRunId) {
      await pool.query('DELETE FROM public.production_runs WHERE id = $1', [manualRunId]);
    }
    if (pool && batchId) {
      await pool.query('DELETE FROM public.production_runs WHERE import_batch_id = $1', [batchId]);
      await pool.query('DELETE FROM public.import_batches WHERE id = $1', [batchId]);
    }
    if (pool && materialId) {
      await pool.query('DELETE FROM public.materials WHERE id = $1', [materialId]);
    }
    await pool?.end();
  });

  it('applies date, machine, material, and text filters with stable metadata', async () => {
    const result = await listProductionRuns({
      startDate: '2026-03-16',
      endDate: '2026-03-17',
      machineId,
      materialId,
      search: 'alpha',
    }, 'admin', pool!);

    expect(result.totalRows).toBe(1);
    expect(result.records.map((record) => record.runNumberRaw)).toEqual(['RUN-ALPHA']);
    expect(result.minDateIso).toBe('2026-03-16');
    expect(result.maxDateIso).toBe('2026-03-16');
  });

  it('filters records by process catalog id', async () => {
    const result = await listProductionRuns({ processId, search: 'run-alpha' }, 'admin', pool!);

    expect(result.records.map((record) => record.runNumberRaw)).toEqual(['RUN-ALPHA']);
  });

  it('filters known indicator values without treating null as false', async () => {
    const newDie = await listProductionRuns({ isNewDie: true, search: 'RUN-ALPHA' }, 'admin', pool!);
    const existingDie = await listProductionRuns({ isNewDie: false, search: 'RUN-BETA' }, 'admin', pool!);
    const pertinax = await listProductionRuns({ hasPertinax: true, search: 'RUN-BETA' }, 'admin', pool!);

    expect(newDie.records.map((record) => record.runNumberRaw)).toEqual(['RUN-ALPHA']);
    expect(existingDie.records.map((record) => record.runNumberRaw)).toEqual(['RUN-BETA']);
    expect(pertinax.records.map((record) => record.runNumberRaw)).toEqual(['RUN-BETA']);
  });

  it('retains invalid raw dates while exposing a null normalized date', async () => {
    const result = await listProductionRuns({ search: 'invalid-date' }, 'admin', pool!);

    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({ runNumberRaw: 'RUN-INVALID-DATE', rawDate: '31/02/2026', dateIso: null });
    expect(result.warnings).toContainEqual(expect.objectContaining({
      rowNumber: 903,
      columnKey: 'date',
      rawValue: '31/02/2026',
      reasonCode: 'INVALID_DATE',
    }));
  });

  it('maps setup-only rows without coercing missing sheets or run time to zero', async () => {
    const result = await listProductionRuns({ search: 'run-setup' }, 'admin', pool!);

    expect(result.records).toHaveLength(1);
    expect(result.records[0]).toMatchObject({
      isSetupOnly: true,
      sheets: null,
      runDurationHours: null,
      reportedDurationHours: 0.5,
    });
  });

  it('creates manual runs through the admin role and preserves nullable indicators and catalog fields', async () => {
    const input: ManualProductionRunInput = {
      processId,
      machineId,
      materialId,
      dieNumber: '  4128 ',
      dieComplexity: 'complex',
      operatorId: null,
      productionDate: '2027-01-03',
      orderNumber: 'REPO-MANUAL-ORDER',
      sheets: 1200,
      runDurationHours: 1.5,
      reportedDurationHours: 2,
      itemsPerSheet: 4,
      reportedRunCount: 1,
      isSetupOnly: false,
      isNewDie: true,
      hasPertinax: false,
      isMySetup: false,
      isWaste: false,
      isLaminate: false,
      isPalletLoading: false,
      shiftNumber: null,
      notes: null,
    };

    await expect(createManualProductionRun({
      ...input,
      machineId: '99999999-9999-4999-8999-999999999999',
    }, pool!)).rejects.toThrow();
    const created = await createManualProductionRun(input, pool!);
    manualRunId = created.id;
    const result = await listProductionRuns({ search: input.orderNumber! }, 'admin', pool!);
    const generatedRun = await pool!.query<{ run_number: string; reported_run_count: number }>(
      'SELECT run_number, reported_run_count FROM public.production_runs WHERE id = $1',
      [created.id]
    );

    expect(result.records).toHaveLength(1);
    expect(generatedRun.rows[0]?.run_number).toMatch(/^\d+$/);
    expect(Number(generatedRun.rows[0]?.reported_run_count)).toBe(1);
    expect(result.records[0]).toMatchObject({
      id: created.id,
      orderNumber: input.orderNumber,
      processId,
      machineId,
      materialId,
      operatorId: null,
      dieNumber: '4128',
      dieComplexity: 'complex',
      isNewDie: true,
      hasPertinax: false,
      shiftNumber: null,
      sourceType: 'manual',
    });
  });

  it('updates and deletes a run without renumbering it and recalculates its run count', async () => {
    const created = await createManualProductionRun({
      processId,
      machineId,
      materialId,
      dieNumber: 'EDIT-4128',
      dieComplexity: 'complex',
      operatorId: null,
      productionDate: '2027-01-03',
      orderNumber: `REPO-MUTATION-${randomUUID()}`,
      sheets: 1200,
      runDurationHours: 1.5,
      reportedDurationHours: 2,
      itemsPerSheet: 4,
      reportedRunCount: 1,
      isSetupOnly: false,
      isNewDie: true,
      hasPertinax: false,
      isMySetup: false,
      isWaste: false,
      isLaminate: false,
      isPalletLoading: false,
      shiftNumber: null,
      notes: 'before edit',
    }, pool!);
    const mutationRunId = created.id;
    try {
      const original = await pool!.query<{ run_number: string | null }>(
        'SELECT run_number FROM public.production_runs WHERE id = $1',
        [mutationRunId]
      );
      const originalRunNumber = original.rows[0]?.run_number;
      const setupOnly = await updateProductionRun(mutationRunId, editInput(machineId, materialId, {
        isSetupOnly: true,
        sheets: null,
        orderNumber: null,
        operatorId: null,
        shiftNumber: null,
        dieNumber: null,
        dieComplexity: null,
        isNewDie: null,
        hasPertinax: null,
        notes: null,
      }), pool!);

      expect(setupOnly).toMatchObject({
        id: mutationRunId,
        runNumberRaw: originalRunNumber,
        nRunValue: 0,
        isSetupOnly: true,
        sheets: null,
        orderNumber: null,
        operatorId: null,
        shiftNumber: null,
        dieNumber: null,
        dieComplexity: null,
        isNewDie: null,
        hasPertinax: null,
        notes: null,
      });

      const production = await updateProductionRun(mutationRunId, editInput(machineId, materialId, {
        isSetupOnly: false,
        sheets: 500,
      }), pool!);
      expect(production).toMatchObject({
        runNumberRaw: originalRunNumber,
        nRunValue: 1,
        isSetupOnly: false,
        sheets: 500,
      });
      expect(await deleteProductionRun(mutationRunId, pool!)).toBe(true);
      expect(await updateProductionRun(mutationRunId, editInput(machineId, materialId), pool!)).toBeNull();
      expect(await deleteProductionRun(mutationRunId, pool!)).toBe(false);
    } finally {
      await pool!.query('DELETE FROM public.production_runs WHERE id = $1', [mutationRunId]);
    }
  });

  it('returns null order numbers to guests and excludes them from guest searches', async () => {
    const guest = await listProductionRuns({ search: 'run-alpha' }, 'guest', pool!);
    const admin = await listProductionRuns({ search: 'run-alpha' }, 'admin', pool!);
    const guestDieSearch = await listProductionRuns({ search: '4128' }, 'guest', pool!);
    const adminDieSearch = await listProductionRuns({ search: '4128' }, 'admin', pool!);
    const guestOrderSearch = await listProductionRuns({ search: 'REPO-ORDER-ALPHA' }, 'guest', pool!);
    const adminOrderSearch = await listProductionRuns({ search: 'REPO-ORDER-ALPHA' }, 'admin', pool!);

    expect(guest.records[0]).toHaveProperty('orderNumber', null);
    expect(JSON.stringify(guest.records)).not.toContain('REPO-ORDER-ALPHA');
    expect(admin.records[0]).toHaveProperty('orderNumber', 'REPO-ORDER-ALPHA');
    expect(guestDieSearch.records.map((record) => record.dieNumber)).toContain('4128');
    expect(adminDieSearch.records.map((record) => record.dieNumber)).toContain('4128');
    expect(guestOrderSearch.records).toHaveLength(0);
    expect(adminOrderSearch.records.map((record) => record.runNumberRaw)).toEqual(['RUN-ALPHA']);
  });

  it('lists seeded catalogs through the guest role without exposing unrelated fields', async () => {
    const catalogs = await listCatalogs('guest', pool!);

    expect(catalogs.processes.map((process) => process.code)).toContain('die_cutting');
    expect(catalogs.machines).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: machineId, name: 'SH-1060SE', supportsWaste: null }),
    ]));
    expect(catalogs.materials.map((material) => material.id)).toContain(materialId);
    expect(catalogs.operators.every((operator) => !('pin' in operator))).toBe(true);
    expect(catalogs.operators.map((operator) => operator.displayName)).toEqual(['С.Г.', 'Г.И.']);
  });

  it('inserts parsed records while preserving nullable historical values', async () => {
    const result = await createProductionRuns(batchId, [parsedRow(905, 'RUN-IMPORTED-NULLS')], pool!);
    const inserted = await listProductionRuns({ search: 'RUN-IMPORTED-NULLS' }, 'admin', pool!);

    expect(result).toEqual({ inserted: 1, skipped: 0 });
    expect(inserted.records).toHaveLength(1);
    expect(inserted.records[0]).toMatchObject({
      orderNumber: null,
      sheets: 12,
      runDurationHours: null,
      reportedDurationHours: null,
      itemsPerSheet: null,
      computedItems: null,
      rowSpeedSheetsPerHour: null,
      nRunValue: null,
      isNewDie: null,
      hasPertinax: null,
      shiftNumber: null,
    });
  });

  it('persists known new-die and pertinax indicators from parsed CSV rows', async () => {
    await createProductionRuns(batchId, [
      parsedRow(909, 'RUN-IMPORTED-INDICATORS', { isNewDie: true, hasPertinax: false }),
    ], pool!);
    const inserted = await listProductionRuns({ search: 'RUN-IMPORTED-INDICATORS' }, 'admin', pool!);

    expect(inserted.records).toHaveLength(1);
    expect(inserted.records[0]).toMatchObject({ isNewDie: true, hasPertinax: false });
  });

  it('records a missing required machine as a skipped source row', async () => {
    const result = await createProductionRuns(batchId, [
      parsedRow(906, 'RUN-MISSING-MACHINE', { machine: null }),
    ], pool!);
    const issues = await pool!.query<{ reason_code: string }>(
      `SELECT reason_code FROM public.import_row_issues
       WHERE import_batch_id = $1 AND source_row_number = 906`,
      [batchId]
    );

    expect(result).toEqual({ inserted: 0, skipped: 1 });
    expect(issues.rows.map((issue) => issue.reason_code)).toContain('MISSING_MACHINE');
  });

  it('rolls back all rows in a repository batch when one insert is malformed', async () => {
    await expect(createProductionRuns(batchId, [
      parsedRow(907, 'RUN-BEFORE-BAD-ROW'),
      parsedRow(908, 'RUN-BAD-DATE', { dateIso: 'not-a-date' }),
    ], pool!)).rejects.toThrow();
    const remaining = await pool!.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM public.production_runs
       WHERE import_batch_id = $1 AND source_row_number IN (907, 908)`,
      [batchId]
    );

    expect(remaining.rows[0]?.count).toBe('0');
  });
});

function editInput(
  machineId: string,
  materialId: string,
  overrides: Partial<UpdateProductionRunInput> = {},
): UpdateProductionRunInput {
  return {
    machineId,
    materialId,
    dieNumber: '4128',
    dieComplexity: 'complex',
    operatorId: null,
    productionDate: '2027-01-03',
    orderNumber: 'REPO-MANUAL-ORDER-UPDATED',
    sheets: 1200,
    runDurationHours: 1.5,
    reportedDurationHours: 2,
    itemsPerSheet: 4,
    isSetupOnly: false,
    isNewDie: true,
    hasPertinax: false,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    shiftNumber: null,
    notes: 'updated manual run',
    ...overrides,
  };
}

function parsedRow(
  rowNumber: number,
  runNumberRaw: string,
  overrides: Partial<NormalizedProductionRecord> = {}
): ParsedProductionRow {
  const record: NormalizedProductionRecord = {
    id: `repo-test-${rowNumber}`,
    rowNumber,
    runNumberRaw,
    date: null,
    dateIso: null,
    monthKey: null,
    orderNumber: null,
    sheets: 12,
    runDurationHours: null,
    reportedDurationHours: null,
    itemsPerSheet: null,
    computedItems: null,
    rowSpeedSheetsPerHour: null,
    material: null,
    materialId: null,
    machine: 'SH-1060SE',
    machineId: null,
    dieNumber: null,
    dieComplexity: null,
    processId: null,
    processCode: null,
    processName: null,
    operatorId: null,
    operator: null,
    shiftNumber: null,
    sourceType: 'csv_import',
    ocrConfidence: null,
    notes: null,
    nRunValue: null,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    isSetupOnly: false,
    isNewDie: null,
    hasPertinax: null,
    ...overrides,
  };
  return {
    record,
    rawDate: record.dateIso,
    rawSourceRow: { run_number: runNumberRaw },
    warnings: [],
  };
}
