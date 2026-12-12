import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Papa from 'papaparse';
import type { Pool } from 'pg';
import { parseProductionCsv } from '../src/utils/csvParser.ts';
import { getDatabasePool, closeDatabasePool } from '../server/src/db/withDatabaseRole.ts';
import { persistRowsInTransaction, type ParsedProductionRow } from '../server/src/repositories/productionRuns.ts';
import type { AdminImportResult, ImportSummary } from '../server/src/types/api.ts';
import type { NormalizedProductionRecord, ValidationWarning } from '../src/types/production.ts';
import { loadProjectEnvFiles } from '../server/src/config/loadEnv.ts';
import { readLegacyArchive } from './legacyArchive.ts';

loadProjectEnvFiles();

const MAX_SOURCE_BYTES = 100 * 1024 * 1024;
const dateHeaderAliases = new Set(['РґР°С‚Р°', 'date', 'дата']);

export interface ImportOptions {
  readonly dryRun: boolean;
  readonly pool?: Pool;
  readonly pinProvider?: () => Promise<string>;
}

export interface ImportCliArguments {
  readonly sourcePath: string;
  readonly dryRun: boolean;
}

interface ExistingBatch {
  readonly parsed_row_count: number;
  readonly inserted_row_count: number;
  readonly skipped_row_count: number;
  readonly warning_count: number;
}

function safeUtf8(bytes: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('SOURCE_NOT_UTF8');
  }
}

function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseRawRows(csvText: string): readonly Record<string, string>[] {
  const parsed = Papa.parse<Record<string, string>>(csvText.replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', ';', '\t'],
    transformHeader: normalizeHeader,
  });
  return parsed.data.map((row) => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, typeof value === 'string' ? value : String(value ?? '')])
  ));
}

function getRawDate(row: Readonly<Record<string, string>>): string | null {
  const key = Object.keys(row).find((header) => dateHeaderAliases.has(header.trim().toLowerCase()));
  const value = key ? row[key]?.trim() : '';
  return value || null;
}

function mapParserRows(
  csvText: string,
  records: readonly NormalizedProductionRecord[],
  warnings: readonly ValidationWarning[]
): readonly ParsedProductionRow[] {
  const rawRows = parseRawRows(csvText);
  const rawRowsByNumber = new Map(rawRows.map((row, index) => [index + 2, row]));
  const warningsByNumber = new Map<number, ValidationWarning[]>();
  for (const warning of warnings) {
    const current = warningsByNumber.get(warning.rowNumber) ?? [];
    current.push(warning);
    warningsByNumber.set(warning.rowNumber, current);
  }

  return records.map((record) => {
    const rowNumber = record.rowNumber;
    if (rowNumber === null) throw new Error('SOURCE_ROW_MAPPING_FAILED');
    const rawSourceRow = rawRowsByNumber.get(rowNumber);
    if (!rawSourceRow) throw new Error('SOURCE_ROW_MAPPING_FAILED');
    return {
      record,
      rawDate: getRawDate(rawSourceRow) ?? record.dateIso,
      rawSourceRow,
      warnings: warningsByNumber.get(rowNumber) ?? [],
    };
  });
}

function collectImportWarnings(rows: readonly ParsedProductionRow[]): readonly ValidationWarning[] {
  return rows.flatMap(({ record, warnings }) => {
    if (record.machine?.trim()) return warnings;
    if (record.rowNumber === null) throw new Error('SOURCE_ROW_MAPPING_FAILED');
    return [
      ...warnings,
      {
        id: `${record.id}-missing-machine`,
        rowNumber: record.rowNumber,
        columnKey: 'machine' as const,
        rawValue: '',
        reasonCode: 'MISSING_MACHINE' as const,
      },
    ];
  });
}

function summarize(
  fileName: string,
  sourceSha256: string,
  parsedRows: number,
  rows: readonly ParsedProductionRow[],
  warningCount: number,
  dateBounds: { readonly minDateIso: string | null; readonly maxDateIso: string | null },
  counts: { readonly insertedRows: number; readonly skippedRows: number; readonly duplicate: boolean; readonly dryRun: boolean }
): ImportSummary {
  const includedRecords = rows
    .map((row) => row.record)
    .filter((record) => Boolean(record.machine?.trim()));
  const totalSheets = includedRecords.reduce(
    (total, record) => total + (!record.isSetupOnly ? record.sheets ?? 0 : 0),
    0
  );
  const totalProductionHours = includedRecords.reduce(
    (total, record) => total + (!record.isSetupOnly && (record.runDurationHours ?? 0) > 0 ? record.runDurationHours! : 0),
    0
  );

  return {
    fileName,
    sourceSha256,
    parsedRows,
    insertedRows: counts.insertedRows,
    skippedRows: counts.skippedRows,
    warningCount,
    minDateIso: dateBounds.minDateIso,
    maxDateIso: dateBounds.maxDateIso,
    totalSheets,
    totalProductionHours,
    weightedSpeed: totalProductionHours > 0 ? totalSheets / totalProductionHours : null,
    duplicate: counts.duplicate,
    dryRun: counts.dryRun,
  };
}

function duplicateSummary(
  fileName: string,
  hash: string,
  rows: readonly ParsedProductionRow[],
  warnings: number,
  bounds: { readonly minDateIso: string | null; readonly maxDateIso: string | null },
  existing: ExistingBatch,
  dryRun: boolean
): ImportSummary {
  return summarize(fileName, hash, existing.parsed_row_count, rows, existing.warning_count || warnings, bounds, {
    insertedRows: 0,
    skippedRows: existing.skipped_row_count,
    duplicate: true,
    dryRun,
  });
}

function parseSourceCsv(csvText: string, fileName: string) {
  const result = parseProductionCsv(csvText, fileName);
  if (!result.ok) {
    throw new Error(result.error.code === 'MISSING_REQUIRED_COLUMNS'
      ? 'MISSING_REQUIRED_COLUMNS'
      : `CSV_${result.error.code}`);
  }
  return result.dataset;
}

async function importCsvContents(
  fileName: string,
  sourceSha256: string,
  csvText: string,
  options: ImportOptions,
  includeWarningDetails: false
): Promise<ImportSummary>;
async function importCsvContents(
  fileName: string,
  sourceSha256: string,
  csvText: string,
  options: ImportOptions,
  includeWarningDetails: true
): Promise<AdminImportResult>;
async function importCsvContents(
  fileName: string,
  sourceSha256: string,
  csvText: string,
  options: ImportOptions,
  includeWarningDetails: boolean
): Promise<ImportSummary | AdminImportResult> {
  const dataset = parseSourceCsv(csvText, fileName);
  const rows = mapParserRows(csvText, dataset.records, dataset.warnings);
  const warningDetails = collectImportWarnings(rows);
  const rawRows = parseRawRows(csvText);
  const missingMachineCount = rows.filter((row) => !row.record.machine?.trim()).length;
  const skippedRows = Math.max(0, rawRows.length - rows.length) + missingMachineCount;
  const predictedInsertedRows = rows.length - missingMachineCount;
  const warningCount = dataset.warnings.length + missingMachineCount;
  const bounds = { minDateIso: dataset.minDateIso, maxDateIso: dataset.maxDateIso };

  if (options.dryRun) {
    const summary = summarize(fileName, sourceSha256, rawRows.length, rows, warningCount, bounds, {
      insertedRows: predictedInsertedRows,
      skippedRows,
      duplicate: false,
      dryRun: true,
    });
    return includeWarningDetails ? { ...summary, warnings: warningDetails } : summary;
  }

  const pool = options.pool ?? getDatabasePool();
  const existing = await pool.query<ExistingBatch>(
    `SELECT parsed_row_count, inserted_row_count, skipped_row_count, warning_count
     FROM public.import_batches WHERE source_sha256 = $1`,
    [sourceSha256]
  );
  if (existing.rows[0]) {
    const summary = duplicateSummary(fileName, sourceSha256, rows, warningCount, bounds, existing.rows[0], false);
    return includeWarningDetails ? { ...summary, warnings: warningDetails } : summary;
  }

  const client = await pool.connect();
  let inTransaction = false;
  try {
    await client.query('BEGIN');
    inTransaction = true;
    const insertedBatch = await client.query<{ id: string }>(
      `INSERT INTO public.import_batches (source_filename, source_sha256, parsed_row_count)
       VALUES ($1, $2, $3)
       ON CONFLICT (source_sha256) DO NOTHING
       RETURNING id::text AS id`,
      [fileName, sourceSha256, rawRows.length]
    );
    const batchId = insertedBatch.rows[0]?.id;
    if (!batchId) {
      const duplicate = await client.query<ExistingBatch>(
        `SELECT parsed_row_count, inserted_row_count, skipped_row_count, warning_count
         FROM public.import_batches WHERE source_sha256 = $1`,
        [sourceSha256]
      );
      await client.query('COMMIT');
      inTransaction = false;
      const row = duplicate.rows[0];
      if (!row) throw new Error('IMPORT_BATCH_STATE_INVALID');
      const summary = duplicateSummary(fileName, sourceSha256, rows, warningCount, bounds, row, false);
      return includeWarningDetails ? { ...summary, warnings: warningDetails } : summary;
    }

    const persisted = await persistRowsInTransaction(client, batchId, rows);
    const insertedRows = persisted.inserted;
    const skippedTotal = Math.max(0, rawRows.length - insertedRows);
    const warningResult = await client.query<{ warning_count: number }>(
      'SELECT count(*)::int AS warning_count FROM public.import_row_issues WHERE import_batch_id = $1',
      [batchId]
    );
    const persistedWarningCount = Number(warningResult.rows[0]?.warning_count ?? warningCount);
    await client.query(
      `UPDATE public.import_batches
       SET inserted_row_count = $2, skipped_row_count = $3, warning_count = $4
       WHERE id = $1`,
      [batchId, insertedRows, skippedTotal, persistedWarningCount]
    );
    await client.query('COMMIT');
    inTransaction = false;
    const summary = summarize(fileName, sourceSha256, rawRows.length, rows, persistedWarningCount, bounds, {
      insertedRows,
      skippedRows: skippedTotal,
      duplicate: false,
      dryRun: false,
    });
    return includeWarningDetails ? { ...summary, warnings: warningDetails } : summary;
  } catch (error) {
    if (inTransaction) await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function importProductionFile(
  sourcePath: string,
  options: ImportOptions
): Promise<ImportSummary> {
  const resolvedPath = resolve(sourcePath);
  let bytes: Buffer;
  try {
    bytes = await readFile(resolvedPath);
  } catch {
    throw new Error('SOURCE_READ_FAILED');
  }
  if (bytes.length > MAX_SOURCE_BYTES) throw new Error('SOURCE_TOO_LARGE');

  const fileName = basename(resolvedPath);
  const sourceSha256 = createHash('sha256').update(bytes).digest('hex');
  let csvText: string;
  const extension = extname(fileName).toLowerCase();
  if (extension === '.csv') {
    csvText = safeUtf8(bytes);
  } else if (extension === '.enc') {
    const pin = options.pinProvider ? await options.pinProvider() : await promptForPin();
    const archive = await readLegacyArchive(safeUtf8(bytes), pin);
    csvText = archive.csvText;
  } else {
    throw new Error('UNSUPPORTED_SOURCE_TYPE');
  }

  return importCsvContents(fileName, sourceSha256, csvText, options, false);
}

export async function importProductionCsvText(
  fileName: string,
  csvText: string,
  options: Omit<ImportOptions, 'pinProvider'>
): Promise<AdminImportResult> {
  if (
    !fileName ||
    basename(fileName) !== fileName ||
    /[\\/]/.test(fileName) ||
    !fileName.toLowerCase().endsWith('.csv')
  ) {
    throw new Error('UNSUPPORTED_SOURCE_TYPE');
  }
  const bytes = Buffer.from(csvText, 'utf8');
  if (bytes.length > MAX_SOURCE_BYTES) throw new Error('SOURCE_TOO_LARGE');
  return importCsvContents(
    fileName,
    createHash('sha256').update(bytes).digest('hex'),
    csvText,
    options,
    true
  );
}

export function parseImportArgs(args: readonly string[]): ImportCliArguments {
  let sourcePath: string | undefined;
  let dryRun = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--source') {
      const value = args[index + 1];
      if (!value || value.startsWith('--')) throw new Error('A source path is required after --source.');
      if (sourcePath) throw new Error('Only one source file can be imported at a time.');
      sourcePath = value;
      index += 1;
    } else if (argument === '--dry-run') {
      dryRun = true;
    } else if (argument === '--pin') {
      throw new Error('PINs must be entered interactively, never as process arguments.');
    } else {
      throw new Error('Unsupported import argument.');
    }
  }
  if (!sourcePath) throw new Error('A source path is required.');
  return { sourcePath, dryRun };
}

export async function promptForPin(
  input: NodeJS.ReadStream = process.stdin,
  output: NodeJS.WriteStream = process.stderr
): Promise<string> {
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    throw new Error('Interactive PIN input requires a TTY.');
  }

  return new Promise((resolvePin, rejectPin) => {
    const characters: string[] = [];
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (error) rejectPin(error);
      else resolvePin(characters.join(''));
    };
    const onData = (chunk: Buffer | string) => {
      const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      for (const character of text) {
        if (character === '\u0003' || character === '\u0004') {
          finish(new Error('Interactive PIN input was cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          finish();
          return;
        }
        if (character === '\u0008' || character === '\u007f') {
          characters.pop();
        } else if (character >= ' ') {
          characters.push(character);
        }
      }
    };

    input.setRawMode(true);
    input.on('data', onData);
    output.write('PIN за tiraji.enc: ');
    input.resume();
  });
}

function safeCliError(error: unknown): string {
  const knownCodes = new Set([
    'ARCHIVE_TOO_LARGE',
    'CSV_EMPTY_FILE',
    'CSV_PARSE_FAILED',
    'DECRYPTION_FAILED',
    'INVALID_ARCHIVE_FORMAT',
    'MISSING_REQUIRED_COLUMNS',
    'SOURCE_NOT_UTF8',
    'SOURCE_READ_FAILED',
    'SOURCE_ROW_MAPPING_FAILED',
    'SOURCE_TOO_LARGE',
    'UNSUPPORTED_ARCHIVE_VERSION',
    'UNSUPPORTED_SOURCE_TYPE',
  ]);
  if (error instanceof Error && knownCodes.has(error.message)) return error.message;
  if (error instanceof Error && error.message === 'Interactive PIN input requires a TTY.') return error.message;
  return 'Import failed; the database transaction was rolled back if it had started.';
}

async function main(): Promise<void> {
  const args = parseImportArgs(process.argv.slice(2));
  const summary = await importProductionFile(args.sourcePath, { dryRun: args.dryRun });
  console.log(JSON.stringify(summary));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(safeCliError(error));
    process.exitCode = 1;
    void closeDatabasePool();
  });
}
