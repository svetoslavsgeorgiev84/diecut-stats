import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool, type PoolClient } from 'pg';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const projectEnvPath = resolve(scriptDirectory, '../.env');
if (typeof process.loadEnvFile === 'function' && existsSync(projectEnvPath)) {
  process.loadEnvFile(projectEnvPath);
}

const anchorMonday = '2026-12-14';
const anchorMondayUtc = Date.UTC(2026, 11, 14);
const millisecondsPerWeek = 7 * 24 * 60 * 60 * 1000;

export type ShiftNumber = 1 | 2;

export interface BackfillWeekSummary {
  readonly isoWeek: string;
  readonly shiftNumber: ShiftNumber;
  readonly updatedRows: number;
}

export interface BackfillSummary {
  readonly dryRun: boolean;
  readonly operatorUpdatedRows: number;
  readonly shiftUpdatedRows: number;
  readonly weeks: readonly BackfillWeekSummary[];
}

export interface BackfillArguments {
  readonly dryRun: boolean;
}

interface UpdatedShiftRow {
  readonly iso_year: number;
  readonly iso_week: number;
  readonly shift_number: number;
}

function mondayUtcForDate(dateIso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    throw new Error('INVALID_RUN_DATE');
  }

  const dateUtc = Date.parse(`${dateIso}T00:00:00.000Z`);
  if (!Number.isFinite(dateUtc) || new Date(dateUtc).toISOString().slice(0, 10) !== dateIso) {
    throw new Error('INVALID_RUN_DATE');
  }

  const monday = new Date(dateUtc);
  const daysSinceMonday = (monday.getUTCDay() + 6) % 7;
  monday.setUTCDate(monday.getUTCDate() - daysSinceMonday);
  return monday.getTime();
}

export function shiftNumberForDate(dateIso: string): ShiftNumber {
  const weekDifference = (mondayUtcForDate(dateIso) - anchorMondayUtc) / millisecondsPerWeek;
  if (!Number.isInteger(weekDifference)) {
    throw new Error('INVALID_ISO_WEEK_DISTANCE');
  }
  return Math.abs(weekDifference) % 2 === 0 ? 1 : 2;
}

export function parseBackfillArgs(args: readonly string[]): BackfillArguments {
  let dryRun = false;
  for (const argument of args) {
    if (argument !== '--dry-run' || dryRun) {
      throw new Error('UNSUPPORTED_ARGUMENT');
    }
    dryRun = true;
  }
  return { dryRun };
}

function toWeekSummary(rows: readonly UpdatedShiftRow[]): readonly BackfillWeekSummary[] {
  const byWeekAndShift = new Map<string, BackfillWeekSummary>();
  for (const row of rows) {
    if (row.shift_number !== 1 && row.shift_number !== 2) {
      throw new Error('INVALID_UPDATED_SHIFT');
    }
    const isoWeek = `${row.iso_year}-W${String(row.iso_week).padStart(2, '0')}`;
    const key = `${isoWeek}:${row.shift_number}`;
    const existing = byWeekAndShift.get(key);
    byWeekAndShift.set(key, {
      isoWeek,
      shiftNumber: row.shift_number,
      updatedRows: (existing?.updatedRows ?? 0) + 1,
    });
  }
  return [...byWeekAndShift.values()].sort((left, right) =>
    left.isoWeek.localeCompare(right.isoWeek) || left.shiftNumber - right.shiftNumber
  );
}

export async function backfillOperatorShifts(
  pool: Pool,
  options: { readonly dryRun: boolean; readonly runIds?: readonly string[] }
): Promise<BackfillSummary> {
  const client: PoolClient = await pool.connect();
  let transactionStarted = false;
  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const operatorResult = await client.query<{ id: string }>(
      'SELECT id::text AS id FROM public.operators WHERE code = $1',
      ['С.Г.']
    );
    const operatorId = operatorResult.rows[0]?.id;
    if (!operatorId) {
      throw new Error('TARGET_OPERATOR_NOT_FOUND');
    }

    const runIds = options.runIds ?? null;
    const operatorUpdate = await client.query(
      `UPDATE public.production_runs AS run
       SET operator_id = $1::uuid
       WHERE run.operator_id IS NULL
         AND ($2::uuid[] IS NULL OR run.id = ANY($2::uuid[]))`,
      [operatorId, runIds]
    );

    const shiftUpdate = await client.query<UpdatedShiftRow>(
      `UPDATE public.production_runs AS run
       SET shift_number = CASE
         WHEN MOD(ABS((DATE_TRUNC('week', run.production_date)::date - $1::date) / 7), 2) = 0 THEN 1
         ELSE 2
       END
       WHERE run.shift_number IS NULL
         AND run.production_date IS NOT NULL
         AND ($2::uuid[] IS NULL OR run.id = ANY($2::uuid[]))
       RETURNING
         EXTRACT(ISOYEAR FROM run.production_date)::int AS iso_year,
         EXTRACT(WEEK FROM run.production_date)::int AS iso_week,
         run.shift_number`,
      [anchorMonday, runIds]
    );

    const summary: BackfillSummary = {
      dryRun: options.dryRun,
      operatorUpdatedRows: operatorUpdate.rowCount ?? operatorUpdate.rows.length,
      shiftUpdatedRows: shiftUpdate.rows.length,
      weeks: toWeekSummary(shiftUpdate.rows),
    };

    if (options.dryRun) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return summary;
    }

    await client.query('COMMIT');
    transactionStarted = false;
    return summary;
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK').catch(() => undefined);
    }
    throw error;
  } finally {
    client.release();
  }
}

function safeCliError(error: unknown): string {
  if (error instanceof Error && error.message === 'DATABASE_URL_REQUIRED') {
    return 'Липсва DATABASE_URL.';
  }
  if (error instanceof Error && error.message === 'UNSUPPORTED_ARGUMENT') {
    return 'Подаден е неподдържан аргумент.';
  }
  if (error instanceof Error && error.message === 'TARGET_OPERATOR_NOT_FOUND') {
    return 'Операторът за backfill не е намерен.';
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = error.code;
    if (typeof code === 'string' && /^[A-Z0-9_]{2,20}$/.test(code)) {
      return `Backfill неуспешен (код ${code}); транзакцията е отменена, ако е била започната.`;
    }
  }
  return 'Backfill неуспешен; транзакцията е отменена, ако е била започната.';
}

async function main(): Promise<void> {
  const args = parseBackfillArgs(process.argv.slice(2));
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL_REQUIRED');
  }

  const pool = new Pool({ connectionString });
  try {
    const summary = await backfillOperatorShifts(pool, args);
    console.log(JSON.stringify(summary));
  } finally {
    await pool.end();
  }
}

const scriptPath = process.argv[1];
const thisScriptPath = fileURLToPath(import.meta.url);
if (scriptPath && resolve(scriptPath) === resolve(thisScriptPath)) {
  main().catch((error: unknown) => {
    console.error(safeCliError(error));
    process.exitCode = 1;
  });
}
