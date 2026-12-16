import type { Pool, PoolClient } from 'pg';
import { getDatabasePool, withDatabaseRole } from '../db/withDatabaseRole.ts';
import { mapProductionRunRow, type ProductionRunRow } from '../mappers/productionRunDto.ts';
import type { AdminProductionRunDto, ManualProductionRunInput, NormalizedProductionRecord, ProductionRunFilters, ProductionRunListResult, UpdateProductionRunInput, ValidationWarning } from '../types/api.ts';
import { hasWorksheetImportSchema } from './worksheet.ts';

export interface ParsedProductionRow {
  readonly record: NormalizedProductionRecord;
  readonly rawDate: string | null;
  readonly rawSourceRow: Readonly<Record<string, string>>;
  readonly warnings: readonly ValidationWarning[];
}

interface FilterSql {
  readonly where: string;
  readonly values: readonly unknown[];
}

interface WarningRow {
  readonly id: string;
  readonly source_row_number: number;
  readonly column_key: ValidationWarning['columnKey'];
  readonly raw_value: string;
  readonly reason_code: ValidationWarning['reasonCode'];
}

const runViewByRole = {
  guest: 'public.guest_production_runs',
  admin: 'public.admin_production_runs',
} as const;

const worksheetSetupColumns = 'r.setup_sheets, r.setup_minutes,';

function buildFilterSql(filters: ProductionRunFilters, role: 'guest' | 'admin'): FilterSql {
  const values: unknown[] = [];
  const conditions: string[] = [];
  const bind = (value: unknown) => {
    values.push(value);
    return `$${values.length}`;
  };

  if (filters.startDate) conditions.push(`r.production_date >= ${bind(filters.startDate)}::date`);
  if (filters.endDate) conditions.push(`r.production_date <= ${bind(filters.endDate)}::date`);
  if (filters.machineId) conditions.push(`r.machine_id = ${bind(filters.machineId)}::uuid`);
  if (filters.materialId) conditions.push(`r.material_id = ${bind(filters.materialId)}::uuid`);
  if (filters.processId) conditions.push(`r.process_id = ${bind(filters.processId)}::uuid`);
  if (filters.isNewDie !== undefined) conditions.push(`r.is_new_die = ${bind(filters.isNewDie)}::boolean`);
  if (filters.hasPertinax !== undefined) conditions.push(`r.has_pertinax = ${bind(filters.hasPertinax)}::boolean`);
  if (filters.search) {
    const term = bind(filters.search.toLocaleLowerCase());
    const orderSearch = role === 'admin' ? ` OR position(${term} in lower(coalesce(r.order_number, ''))) > 0` : '';
    conditions.push(`(
      position(${term} in lower(coalesce(r.run_number, ''))) > 0
      OR position(${term} in lower(coalesce(r.die_number, ''))) > 0
      OR position(${term} in lower(coalesce(machine.name, ''))) > 0
      OR position(${term} in lower(coalesce(material.name, ''))) > 0
      OR position(${term} in lower(coalesce(process.name, ''))) > 0${orderSearch}
    )`);
  }

  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', values };
}

function mapWarning(row: WarningRow): ValidationWarning {
  return {
    id: row.id,
    rowNumber: Number(row.source_row_number),
    columnKey: row.column_key,
    rawValue: row.raw_value,
    reasonCode: row.reason_code,
  };
}

export async function listProductionRuns(
  filters: ProductionRunFilters,
  role: 'guest' | 'admin',
  poolOverride?: Pool
): Promise<ProductionRunListResult> {
  const pool = poolOverride ?? getDatabasePool();
  const filter = buildFilterSql(filters, role);

  return withDatabaseRole(role, async (client) => {
    const from = `FROM ${runViewByRole[role]} AS r
      LEFT JOIN public.machines AS machine ON machine.id = r.machine_id
      LEFT JOIN public.materials AS material ON material.id = r.material_id
      LEFT JOIN public.operators AS operator ON operator.id = r.operator_id
      LEFT JOIN public.processes AS process ON process.id = r.process_id`;
    const metadata = await client.query<{
      total_rows: number;
      min_date_iso: string | null;
      max_date_iso: string | null;
    }>(
      `SELECT count(*)::int AS total_rows,
              min(r.production_date)::text AS min_date_iso,
              max(r.production_date)::text AS max_date_iso
       ${from}
       ${filter.where}`,
      [...filter.values]
    );
    const includeWorksheetSetup = role === 'admin' && await hasWorksheetImportSchema(client);
    const rows = await client.query<ProductionRunRow>(
      `SELECT r.id::text AS id,
              r.source_row_number,
              r.run_number,
              r.raw_date,
              r.production_date::text AS production_date,
              r.process_id::text AS process_id,
              process.code AS process_code,
              process.name AS process_name,
              r.machine_id::text AS machine_id,
              r.material_id::text AS material_id,
              r.die_number,
              r.die_complexity,
              r.operator_id::text AS operator_id,
              ${role === 'admin' ? 'r.order_number' : 'NULL::text'} AS order_number,
              ${includeWorksheetSetup ? worksheetSetupColumns : ''}
              r.sheets,
              r.run_duration_hours,
              r.reported_duration_hours,
              r.items_per_sheet,
              r.is_setup_only,
              r.source_type,
              r.ocr_confidence,
              r.is_new_die,
              r.has_pertinax,
              r.is_my_setup,
              r.has_waste,
              r.is_laminate,
              r.is_pallet_loading,
              r.shift_number,
              operator.display_name AS operator_name,
              machine.name AS machine_name,
              material.name AS material_name,
              r.reported_run_count,
              r.notes,
              r.import_batch_id::text AS import_batch_id
       ${from}
       ${filter.where}
       ORDER BY r.production_date ASC NULLS LAST, r.source_row_number ASC NULLS LAST, r.id ASC`,
      [...filter.values]
    );

    const records = rows.rows.map((row) => mapProductionRunRow(row, role));
    const sourceRows = rows.rows.filter((row) => row.import_batch_id && row.source_row_number !== null);
    let warnings: ValidationWarning[] = [];
    if (sourceRows.length > 0) {
      const batchIds = sourceRows.map((row) => row.import_batch_id!);
      const rowNumbers = sourceRows.map((row) => Number(row.source_row_number));
      const issueRows = await client.query<WarningRow>(
        `SELECT issue.id::text AS id,
                issue.source_row_number,
                issue.column_key,
                issue.raw_value,
                issue.reason_code
         FROM public.import_row_issues AS issue
         JOIN unnest($1::uuid[], $2::integer[]) AS source(import_batch_id, source_row_number)
           ON source.import_batch_id = issue.import_batch_id
          AND source.source_row_number = issue.source_row_number
         ORDER BY issue.source_row_number, issue.id`,
        [batchIds, rowNumbers]
      );
      warnings = issueRows.rows.map(mapWarning);
    }

    return {
      records,
      totalRows: Number(metadata.rows[0]?.total_rows ?? 0),
      minDateIso: metadata.rows[0]?.min_date_iso ?? null,
      maxDateIso: metadata.rows[0]?.max_date_iso ?? null,
      warnings,
    };
  }, pool);
}

async function findProcessId(client: PoolClient): Promise<string> {
  const result = await client.query<{ id: string }>(
    "SELECT id::text AS id FROM public.processes WHERE code = 'die_cutting'"
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('The die-cutting process catalog is not initialized.');
  return id;
}

async function upsertMachine(client: PoolClient, processId: string, name: string): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO public.machines (process_id, name)
     VALUES ($1, $2)
     ON CONFLICT (process_id, normalized_name) DO UPDATE SET name = public.machines.name
     RETURNING id::text AS id`,
    [processId, name]
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('Machine catalog upsert failed.');
  return id;
}

async function upsertMaterial(client: PoolClient, name: string): Promise<string> {
  const result = await client.query<{ id: string }>(
    `INSERT INTO public.materials (name)
     VALUES ($1)
     ON CONFLICT (normalized_name) DO UPDATE SET name = public.materials.name
     RETURNING id::text AS id`,
    [name]
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('Material catalog upsert failed.');
  return id;
}

async function insertIssues(client: PoolClient, batchId: string, row: ParsedProductionRow): Promise<void> {
  for (const warning of row.warnings) {
    await client.query(
      `INSERT INTO public.import_row_issues (
         import_batch_id, source_row_number, column_key, raw_value, reason_code
       ) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [batchId, row.record.rowNumber, warning.columnKey, warning.rawValue, warning.reasonCode]
    );
  }
}

async function insertParsedRows(
  client: PoolClient,
  batchId: string,
  rows: readonly ParsedProductionRow[]
): Promise<{ inserted: number; skipped: number }> {
  const processId = await findProcessId(client);
  let inserted = 0;
  let skipped = 0;

  for (const row of rows) {
    await insertIssues(client, batchId, row);
    const machineName = row.record.machine?.trim();
    if (!machineName) {
      await client.query(
        `INSERT INTO public.import_row_issues (
           import_batch_id, source_row_number, column_key, raw_value, reason_code
         ) VALUES ($1, $2, 'machine', '', 'MISSING_MACHINE') ON CONFLICT DO NOTHING`,
        [batchId, row.record.rowNumber]
      );
      skipped += 1;
      continue;
    }

    const machineId = await upsertMachine(client, processId, machineName);
    const materialId = row.record.material?.trim()
      ? await upsertMaterial(client, row.record.material.trim())
      : null;
    const record = row.record;
    await client.query(
      `INSERT INTO public.production_runs (
         process_id, machine_id, material_id, production_date, raw_date, run_number,
         reported_run_count, order_number, sheets, run_duration_hours, reported_duration_hours,
         items_per_sheet, is_setup_only, is_my_setup, has_waste, is_laminate, is_pallet_loading,
         is_new_die, has_pertinax, shift_number, source_type, source_row_number, import_batch_id, raw_source_row
       ) VALUES (
         $1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
         $18, $19, NULL, 'csv_import', $20, $21, $22::jsonb
       )`,
      [
        processId,
        machineId,
        materialId,
        record.dateIso,
        row.rawDate,
        record.runNumberRaw,
        record.nRunValue,
        record.orderNumber,
        record.sheets,
        record.runDurationHours,
        record.reportedDurationHours,
        record.itemsPerSheet,
        record.isSetupOnly,
        record.isMySetup,
        record.isWaste,
        record.isLaminate,
        record.isPalletLoading,
        record.isNewDie,
        record.hasPertinax,
        record.rowNumber,
        batchId,
        JSON.stringify(row.rawSourceRow),
      ]
    );
    inserted += 1;
  }

  return { inserted, skipped };
}

export async function createManualProductionRun(
  input: ManualProductionRunInput,
  poolOverride?: Pool
): Promise<{ readonly id: string }> {
  return withDatabaseRole('admin', async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [1145324373]);
    const derivedRunCount = !input.isSetupOnly && input.sheets !== null && input.sheets > 0 ? 1 : 0;
    const result = await client.query<{ id: string }>(
      `WITH next_run_number AS MATERIALIZED (
         SELECT (COALESCE(MAX(run_number::numeric), 0) + 1)::text AS value
         FROM public.production_runs
         WHERE run_number ~ '^[0-9]+$'
       )
       INSERT INTO public.production_runs (
         process_id, machine_id, operator_id, material_id, production_date, raw_date, run_number,
         die_number, die_complexity,
         reported_run_count, order_number, sheets, run_duration_hours, reported_duration_hours,
         items_per_sheet, is_setup_only, is_new_die, has_pertinax, is_my_setup, has_waste,
         is_laminate, is_pallet_loading, shift_number, source_type, notes
       )
       SELECT
         $1::uuid, $2::uuid, $3::uuid, $4::uuid, $5::date, $5, next_run_number.value,
         $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, 'manual', $22
       FROM next_run_number
       RETURNING id::text AS id`,
      [
        input.processId,
        input.machineId,
        input.operatorId,
        input.materialId,
        input.productionDate,
        input.dieNumber?.trim() || null,
        input.dieComplexity ?? null,
        derivedRunCount,
        input.orderNumber,
        input.sheets,
        input.runDurationHours,
        input.reportedDurationHours,
        input.itemsPerSheet,
        input.isSetupOnly,
        input.isNewDie,
        input.hasPertinax,
        input.isMySetup,
        input.isWaste,
        input.isLaminate,
        input.isPalletLoading,
        input.shiftNumber,
        input.notes,
      ]
    );
    const id = result.rows[0]?.id;
    if (!id) throw new Error('Manual production run insert returned no id.');
    return { id };
  }, poolOverride ?? getDatabasePool());
}

export async function updateProductionRun(
  id: string,
  input: UpdateProductionRunInput,
  poolOverride?: Pool
): Promise<AdminProductionRunDto | null> {
  return withDatabaseRole('admin', async (client) => {
    const includeWorksheetSetup = await hasWorksheetImportSchema(client);
    const updateWorksheetSetup = includeWorksheetSetup ? `setup_minutes = CASE
               WHEN ocr_scan_id IS NULL THEN setup_minutes
               WHEN $13::boolean AND $11::numeric > 0 THEN round($11::numeric * 60)::integer
               WHEN $11::numeric > $10::numeric THEN round(($11::numeric - $10::numeric) * 60)::integer END,` : '';
    const result = await client.query<ProductionRunRow>(
      `WITH updated AS (
         UPDATE public.production_runs
         SET machine_id = $2::uuid,
             material_id = $3::uuid,
             die_number = $4,
             die_complexity = $5,
             operator_id = $6::uuid,
             production_date = $7::date,
             raw_date = $7,
             order_number = $8,
             sheets = $9::numeric,
             run_duration_hours = $10::numeric,
             reported_duration_hours = $11::numeric,
             items_per_sheet = $12::numeric,
             is_setup_only = $13::boolean,
             is_new_die = $14::boolean,
             has_pertinax = $15::boolean,
             is_my_setup = $16::boolean,
             has_waste = $17::boolean,
             is_laminate = $18::boolean,
             is_pallet_loading = $19::boolean,
             shift_number = $20::smallint,
             notes = $21,
             ${updateWorksheetSetup}
             reported_run_count = CASE WHEN $9::numeric > 0 AND NOT $13::boolean THEN 1 ELSE 0 END,
             updated_at = now()
         WHERE id = $1::uuid
         RETURNING *
       )
       SELECT r.id::text AS id,
              r.source_row_number,
              r.run_number,
              r.raw_date,
              r.production_date::text AS production_date,
              r.process_id::text AS process_id,
              process.code AS process_code,
              process.name AS process_name,
              r.machine_id::text AS machine_id,
              r.material_id::text AS material_id,
              r.die_number,
              r.die_complexity,
              r.operator_id::text AS operator_id,
              r.order_number,
              ${includeWorksheetSetup ? worksheetSetupColumns : ''}
              r.sheets,
              r.run_duration_hours,
              r.reported_duration_hours,
              r.items_per_sheet,
              r.is_setup_only,
              r.is_new_die,
              r.has_pertinax,
              r.source_type,
              r.ocr_confidence,
              r.is_my_setup,
              r.has_waste,
              r.is_laminate,
              r.is_pallet_loading,
              r.shift_number,
              operator.display_name AS operator_name,
              machine.name AS machine_name,
              material.name AS material_name,
              r.reported_run_count,
              r.notes,
              r.import_batch_id::text AS import_batch_id
       FROM updated AS r
       JOIN public.processes AS process ON process.id = r.process_id
       JOIN public.machines AS machine ON machine.id = r.machine_id
       LEFT JOIN public.materials AS material ON material.id = r.material_id
       LEFT JOIN public.operators AS operator ON operator.id = r.operator_id`,
      [
        id,
        input.machineId,
        input.materialId,
        input.dieNumber?.trim() || null,
        input.dieComplexity ?? null,
        input.operatorId,
        input.productionDate,
        input.orderNumber,
        input.sheets,
        input.runDurationHours,
        input.reportedDurationHours,
        input.itemsPerSheet,
        input.isSetupOnly,
        input.isNewDie,
        input.hasPertinax,
        input.isMySetup,
        input.isWaste,
        input.isLaminate,
        input.isPalletLoading,
        input.shiftNumber,
        input.notes,
      ]
    );
    const row = result.rows[0];
    return row ? mapProductionRunRow(row, 'admin') : null;
  }, poolOverride ?? getDatabasePool());
}

export async function deleteProductionRun(id: string, poolOverride?: Pool): Promise<boolean> {
  return withDatabaseRole('admin', async (client) => {
    const result = await client.query(
      'DELETE FROM public.production_runs WHERE id = $1::uuid',
      [id]
    );
    return (result.rowCount ?? result.rows.length) > 0;
  }, poolOverride ?? getDatabasePool());
}

export async function createProductionRuns(
  batchId: string,
  rows: readonly ParsedProductionRow[],
  poolOverride?: Pool
): Promise<{ inserted: number; skipped: number }> {
  const pool = poolOverride ?? getDatabasePool();
  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN');
    inTransaction = true;
    const result = await insertParsedRows(client, batchId, rows);
    await client.query(
      `UPDATE public.import_batches
       SET inserted_row_count = $2, skipped_row_count = $3,
           warning_count = (SELECT count(*)::int FROM public.import_row_issues WHERE import_batch_id = $1)
       WHERE id = $1`,
      [batchId, result.inserted, result.skipped]
    );
    await client.query('COMMIT');
    inTransaction = false;
    return result;
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function persistRowsInTransaction(
  client: PoolClient,
  batchId: string,
  rows: readonly ParsedProductionRow[]
): Promise<{ inserted: number; skipped: number }> {
  return insertParsedRows(client, batchId, rows);
}

