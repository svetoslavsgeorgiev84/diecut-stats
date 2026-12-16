import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { createManualProductionRun, listProductionRuns } from '../../src/repositories/productionRuns';
import type { ProductionRunRow } from '../../src/mappers/productionRunDto';
import type { AdminProductionRunDto, ManualProductionRunInput } from '../../src/types/api';

type EditProductionRunInput = Omit<ManualProductionRunInput, 'processId' | 'reportedRunCount'>;

describe('production-run repository guest access', () => {
  it('returns a null order number and excludes order numbers from guest search SQL', async () => {
    const statements: string[] = [];
    const client = {
      query: vi.fn(async (statement: string) => {
        statements.push(statement);
        if (statement.includes('count(*)::int AS total_rows')) {
          return { rows: [{ total_rows: 1, min_date_iso: '2026-03-16', max_date_iso: '2026-03-16' }] };
        }
        if (statement.includes('SELECT r.id::text AS id')) return { rows: [guestRow] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;

    const result = await listProductionRuns({ search: 'REPO-ORDER-ALPHA' }, 'guest', pool);

    expect(result.records[0]).toHaveProperty('orderNumber', null);
    const recordsStatement = statements.find((statement) => statement.includes('SELECT r.id::text AS id'));
    expect(recordsStatement).toContain('NULL::text AS order_number');
    expect(recordsStatement).not.toContain('r.order_number');
    const searchStatements = statements.filter((statement) => statement.includes('position('));
    expect(searchStatements).toHaveLength(2);
    expect(searchStatements.every((statement) => statement.includes("r.die_number"))).toBe(true);
    expect(searchStatements.every((statement) => !statement.includes('r.order_number'))).toBe(true);
  });
});

describe('admin access before the OCR migration', () => {
  it('lists existing runs on schema 009 without reading OCR setup columns', async () => {
    const client = {
      query: vi.fn(async (statement: string) => {
        if (statement.includes('count(*)::int AS total_rows')) {
          return { rows: [{ total_rows: 1, min_date_iso: '2026-03-16', max_date_iso: '2026-03-16' }] };
        }
        if (statement.includes('SELECT r.id::text AS id')) {
          if (statement.includes('r.setup_sheets') || statement.includes('r.setup_minutes')) {
            throw new Error('column r.setup_sheets does not exist');
          }
          return { rows: [adminUpdatedRow] };
        }
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;

    const result = await listProductionRuns({}, 'admin', pool);

    expect(result.records).toMatchObject([{ id: 'run-1', orderNumber: 'ORDER-1', isNewDie: null }]);
  });
});

describe('manual production-run repository writes', () => {
  it('generates the next numeric run number and recalculates the run indicator', async () => {
    const statements: string[] = [];
    const parameters: unknown[][] = [];
    const client = {
      query: vi.fn(async (statement: string, values?: unknown[]) => {
        statements.push(statement);
        parameters.push(values ?? []);
        if (statement.includes('INSERT INTO public.production_runs')) return { rows: [{ id: 'manual-run-1' }] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;

    await createManualProductionRun({
      processId: '11111111-1111-4111-8111-111111111111',
      machineId: '22222222-2222-4222-8222-222222222222',
      materialId: '33333333-3333-4333-8333-333333333333',
      dieNumber: '  4128 ',
      dieComplexity: 'complex',
      operatorId: null,
      productionDate: '2027-01-03',
      orderNumber: null,
      sheets: 500,
      runDurationHours: 1.5,
      reportedDurationHours: 1.75,
      itemsPerSheet: 2,
      reportedRunCount: 0,
      isSetupOnly: false,
      isNewDie: null,
      hasPertinax: null,
      isMySetup: false,
      isWaste: false,
      isLaminate: false,
      isPalletLoading: false,
      shiftNumber: null,
      notes: null,
    }, pool);

    expect(statements[2]).toContain('pg_advisory_xact_lock');
    const insertStatement = statements.find((statement) => statement.includes('INSERT INTO public.production_runs'));
    expect(insertStatement).toContain('COALESCE(MAX(run_number::numeric), 0) + 1');
    expect(insertStatement).toContain("WHERE run_number ~ '^[0-9]+$'");
    expect(parameters[3]?.[5]).toBe('4128');
    expect(parameters[3]?.[6]).toBe('complex');
    expect(parameters[3]?.[7]).toBe(1);
  });

  it('stores zero for setup-only runs even if a client supplied one', async () => {
    const parameters: unknown[][] = [];
    const client = {
      query: vi.fn(async (statement: string, values?: unknown[]) => {
        if (values) parameters.push(values);
        if (statement.includes('INSERT INTO public.production_runs')) return { rows: [{ id: 'setup-run-1' }] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;

    await createManualProductionRun({
      processId: '11111111-1111-4111-8111-111111111111',
      machineId: '22222222-2222-4222-8222-222222222222',
      materialId: '33333333-3333-4333-8333-333333333333',
      dieNumber: null,
      dieComplexity: null,
      operatorId: null,
      productionDate: '2027-01-03',
      orderNumber: null,
      sheets: null,
      runDurationHours: null,
      reportedDurationHours: null,
      itemsPerSheet: null,
      reportedRunCount: 1,
      isSetupOnly: true,
      isNewDie: null,
      hasPertinax: null,
      isMySetup: false,
      isWaste: false,
      isLaminate: false,
      isPalletLoading: false,
      shiftNumber: null,
      notes: null,
    }, pool);

    expect(parameters.at(-1)?.[7]).toBe(0);
  });
});

describe('admin production-run mutations', () => {
  it('updates one record without changing its run number and recalculates its run count', async () => {
    const calls: Array<{ statement: string; values: unknown[] }> = [];
    const client = {
      query: vi.fn(async (statement: string, values?: unknown[]) => {
        calls.push({ statement, values: values ?? [] });
        if (statement.includes('WITH updated AS')) return { rows: [adminUpdatedRow] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const repository = await import('../../src/repositories/productionRuns');
    const method = Reflect.get(repository, 'updateProductionRun');

    expect(method).toBeTypeOf('function');
    const updateProductionRun = method as (
      id: string,
      input: EditProductionRunInput,
      poolOverride?: Pool,
    ) => Promise<AdminProductionRunDto | null>;
    const result = await updateProductionRun('run-1', editInput({
      isSetupOnly: true,
      sheets: null,
      isNewDie: null,
      hasPertinax: null,
      operatorId: null,
      shiftNumber: null,
      orderNumber: null,
      notes: null,
    }), pool);

    expect(result).toMatchObject({ id: 'run-1', runNumberRaw: '17', orderNumber: 'ORDER-1' });
    expect(calls[1]?.statement).toBe('SET LOCAL ROLE diecut_admin');
    const update = calls.find(({ statement }) => statement.includes('WITH updated AS'));
    expect(update?.statement).toContain('reported_run_count = CASE');
    expect(update?.statement).not.toMatch(/SET[\s\S]*?run_number\s*=/i);
    expect(update?.statement).not.toMatch(/setup_(sheets|minutes)|ocr_scan_id/);
    expect(update?.values).toContain(null);
    expect(update?.values).toContain(true);
  });

  it('returns null when the run to update does not exist', async () => {
    const client = {
      query: vi.fn(async () => ({ rows: [] })),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const repository = await import('../../src/repositories/productionRuns');
    const method = Reflect.get(repository, 'updateProductionRun');

    expect(method).toBeTypeOf('function');
    const updateProductionRun = method as (
      id: string,
      input: EditProductionRunInput,
      poolOverride?: Pool,
    ) => Promise<AdminProductionRunDto | null>;

    await expect(updateProductionRun('missing-run', editInput(), pool)).resolves.toBeNull();
  });

  it('deletes only the requested record and reports whether it existed', async () => {
    const statements: string[] = [];
    const client = {
      query: vi.fn(async (statement: string) => {
        statements.push(statement);
        return statement.includes('DELETE FROM public.production_runs') ? { rows: [{ id: 'run-1' }] } : { rows: [] };
      }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn(async () => client) } as unknown as Pool;
    const repository = await import('../../src/repositories/productionRuns');
    const method = Reflect.get(repository, 'deleteProductionRun');

    expect(method).toBeTypeOf('function');
    const deleteProductionRun = method as (id: string, poolOverride?: Pool) => Promise<boolean>;

    await expect(deleteProductionRun('run-1', pool)).resolves.toBe(true);
    expect(statements).toContain('SET LOCAL ROLE diecut_admin');
    expect(statements.some((statement) => statement.includes('DELETE FROM public.production_runs'))).toBe(true);
  });
});

function editInput(overrides: Partial<EditProductionRunInput> = {}): EditProductionRunInput {
  return {
    machineId: 'machine-1',
    materialId: 'material-1',
    dieNumber: null,
    dieComplexity: null,
    operatorId: null,
    productionDate: '2027-01-03',
    orderNumber: 'ORDER-1',
    sheets: 500,
    runDurationHours: 1.5,
    reportedDurationHours: 1.75,
    itemsPerSheet: 2,
    isSetupOnly: false,
    isNewDie: true,
    hasPertinax: false,
    isMySetup: false,
    isWaste: false,
    isLaminate: false,
    isPalletLoading: false,
    shiftNumber: 1,
    notes: 'updated',
    ...overrides,
  };
}

const guestRow: ProductionRunRow = {
  id: 'run-1',
  source_row_number: 1,
  run_number: 'RUN-ALPHA',
  raw_date: '2026-03-16',
  production_date: '2026-03-16',
  process_id: 'process-1',
  process_code: 'die_cutting',
  process_name: 'Die cutting',
  machine_id: 'machine-1',
  material_id: null,
  die_number: null,
  die_complexity: null,
  operator_id: null,
  sheets: 10,
  run_duration_hours: 1,
  reported_duration_hours: 1,
  items_per_sheet: 1,
  is_setup_only: false,
  is_new_die: null,
  has_pertinax: null,
  source_type: 'csv_import',
  ocr_confidence: null,
  is_my_setup: false,
  has_waste: false,
  is_laminate: false,
  is_pallet_loading: false,
  shift_number: null,
  operator_name: null,
  machine_name: 'SH-1060SE',
  material_name: null,
  reported_run_count: 1,
  notes: null,
  import_batch_id: null,
};

const adminUpdatedRow: ProductionRunRow = {
  ...guestRow,
  run_number: '17',
  order_number: 'ORDER-1',
  source_type: 'manual',
  is_setup_only: true,
  sheets: null,
  reported_run_count: 0,
  notes: null,
};
