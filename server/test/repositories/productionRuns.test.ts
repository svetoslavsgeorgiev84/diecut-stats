import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'vitest';
import { listProductionRuns } from '../../src/repositories/productionRuns';
import type { ProductionRunRow } from '../../src/mappers/productionRunDto';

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
    expect(searchStatements.every((statement) => !statement.includes('r.order_number'))).toBe(true);
  });
});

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
