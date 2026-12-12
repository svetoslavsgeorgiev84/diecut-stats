import { createCipheriv, createHash, pbkdf2Sync, randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { importProductionCsvText, importProductionFile, parseImportArgs, promptForPin } from './import-production';
import { readLegacyArchive } from './legacyArchive';

const fixturePath = new URL('../src/test/fixtures/production-v1.csv', import.meta.url);
const fixture = await readFile(fixturePath, 'utf8');

function encryptGcm(key: Buffer, iv: Buffer, plain: Buffer): Buffer {
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  return Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}

function wrapDataKey(dataKey: Buffer, pin: string) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const wrappingKey = pbkdf2Sync(pin, salt, 120_000, 32, 'sha256');
  return {
    saltB64: salt.toString('base64'),
    ivB64: iv.toString('base64'),
    wrappedKeyB64: encryptGcm(wrappingKey, iv, dataKey).toString('base64'),
  };
}

function makeLegacyArchive(csvText: string, fileName: string, pin: string): string {
  const dataKey = randomBytes(32);
  const dataIv = randomBytes(12);
  return JSON.stringify({
    version: 1,
    fileName,
    createdAt: new Date().toISOString(),
    dataIvB64: dataIv.toString('base64'),
    ciphertextB64: encryptGcm(dataKey, dataIv, Buffer.from(csvText, 'utf8')).toString('base64'),
    slots: { guest: null, admin: wrapDataKey(dataKey, pin) },
  });
}

function makeCsv(header: string, runNumber: string, sheets: string): string {
  return `${header}\n${runNumber},2026-03-20,ORDER-${runNumber},${sheets},01:00,01:00,1,РљР°СЂС‚РѕРЅ,SH-1060SE,1,,,,\n`;
}

describe('version-1 legacy archive decryption', () => {
  it('decrypts the existing PBKDF2 and AES-GCM envelope', async () => {
    const archive = makeLegacyArchive(fixture, 'legacy.csv', 'correct-pin');

    await expect(readLegacyArchive(archive, 'correct-pin')).resolves.toEqual({
      csvText: fixture,
      fileName: 'legacy.csv',
    });
  });

  it('rejects a wrong PIN without exposing encrypted content', async () => {
    const archive = makeLegacyArchive(fixture, 'legacy.csv', 'correct-pin');

    await expect(readLegacyArchive(archive, 'wrong-pin')).rejects.toThrow('DECRYPTION_FAILED');
  });

  it('rejects unsupported and malformed archive envelopes', async () => {
    await expect(readLegacyArchive(JSON.stringify({ version: 2 }), 'pin')).rejects.toThrow('UNSUPPORTED_ARCHIVE_VERSION');
    await expect(readLegacyArchive('{', 'pin')).rejects.toThrow('INVALID_ARCHIVE_FORMAT');
  });
});

describe('safe import CLI inputs and PIN prompt', () => {
  it('requires a source path and never accepts a PIN argument', () => {
    expect(() => parseImportArgs(['--source', 'data.csv'])).not.toThrow();
    expect(() => parseImportArgs(['--source', 'data.csv', '--pin', '1234'])).toThrow('PINs must be entered interactively');
    expect(() => parseImportArgs(['--dry-run'])).toThrow('A source path is required');
  });

  it('reads the archive PIN without echoing typed characters', async () => {
    const input = Object.assign(new EventEmitter(), {
      isTTY: true,
      setRawMode: vi.fn(),
      resume: vi.fn(),
      pause: vi.fn(),
    }) as unknown as NodeJS.ReadStream;
    const output = { write: vi.fn() } as unknown as NodeJS.WriteStream;

    const pending = promptForPin(input, output);
    input.emit('data', Buffer.from('secret-pin\r'));
    await expect(pending).resolves.toBe('secret-pin');

    expect(output.write).toHaveBeenCalledWith('PIN за tiraji.enc: ');
    expect(output.write).not.toHaveBeenCalledWith('secret-pin');
    expect(input.setRawMode).toHaveBeenNthCalledWith(1, true);
    expect(input.setRawMode).toHaveBeenLastCalledWith(false);
  });
});

describe('CSV and encrypted archive import preparation', () => {
  it('returns details for validation warnings on inserted and skipped rows', async () => {
    const header = fixture.split(/\r?\n/, 1)[0]!;
    const csv = makeCsv(header, 'IMPORT-MISSING-MACHINE', '250').replace('SH-1060SE', '');

    const result = await importProductionCsvText('warnings.csv', csv, { dryRun: true });

    expect(result.skippedRows).toBe(1);
    expect(result.warningCount).toBe(result.warnings.length);
    expect(result.warnings).toContainEqual(expect.objectContaining({
      rowNumber: 2,
      columnKey: 'machine',
      rawValue: '',
      reasonCode: 'MISSING_MACHINE',
    }));
  });

  it('prepares a plain CSV dry run using the current production parser', async () => {
    const result = await importProductionFile(fileURLToPath(fixturePath), { dryRun: true });

    expect(result).toMatchObject({
      fileName: basename(fileURLToPath(fixturePath)),
      parsedRows: 4,
      insertedRows: 3,
      skippedRows: 1,
      minDateIso: '2026-03-16',
      maxDateIso: '2026-03-17',
      totalSheets: 2469,
      totalProductionHours: 2,
      weightedSpeed: 1234.5,
      duplicate: false,
      dryRun: true,
    });
    expect(result.warningCount).toBeGreaterThan(0);
    expect(result.sourceSha256).toBe(createHash('sha256').update(fixture, 'utf8').digest('hex'));
    expect(JSON.stringify(result)).not.toContain('ORD-');
  });

  it('decrypts a synthetic v1 archive through the same parser in dry-run mode', async () => {
    const archive = makeLegacyArchive(fixture, 'legacy.csv', 'archive-pin');
    const dir = await mkdtemp(join(tmpdir(), 'diecut-import-'));
    try {
      const sourcePath = join(dir, 'tiraji.enc');
      await writeFile(sourcePath, archive, 'utf8');
      const result = await importProductionFile(sourcePath, {
        dryRun: true,
        pinProvider: async () => 'archive-pin',
      });

      expect(result.fileName).toBe('tiraji.enc');
      expect(result.parsedRows).toBe(4);
      expect(result.dryRun).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects CSVs that omit required production columns', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'diecut-import-'));
    try {
      const sourcePath = join(dir, 'missing-columns.csv');
      await writeFile(sourcePath, 'date,sheets\n2026-03-20,100\n', 'utf8');
      await expect(importProductionFile(sourcePath, { dryRun: true })).rejects.toThrow('MISSING_REQUIRED_COLUMNS');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

const databaseIntegrationEnabled = Boolean(process.env.TEST_DATABASE_URL);
let pool: Pool | undefined;
let tempDirectory: string | undefined;
const sourceHashes: string[] = [];

describe.skipIf(!databaseIntegrationEnabled)('PostgreSQL idempotent production imports', () => {
  beforeAll(async () => {
    const connectionString = process.env.TEST_DATABASE_URL;
    if (!connectionString) throw new Error('TEST_DATABASE_URL is required for import integration tests.');
    pool = new Pool({ connectionString });
    const { runMigrations } = await import('../server/src/db/migrate');
    await runMigrations(pool);
    tempDirectory = await mkdtemp(join(tmpdir(), 'diecut-import-integration-'));
  });

  afterAll(async () => {
    if (pool && sourceHashes.length > 0) {
      await pool.query(
        `DELETE FROM public.production_runs
         WHERE import_batch_id IN (SELECT id FROM public.import_batches WHERE source_sha256 = ANY($1::text[]))`,
        [sourceHashes]
      );
      await pool.query('DELETE FROM public.import_batches WHERE source_sha256 = ANY($1::text[])', [sourceHashes]);
    }
    await pool?.end();
    if (tempDirectory) await rm(tempDirectory, { recursive: true, force: true });
  });

  it('commits once and treats the same checksum as a successful no-op', async () => {
    const header = fixture.split(/\r?\n/, 1)[0]!;
    const uniqueRun = `IMPORT-${randomBytes(8).toString('hex')}`;
    const content = makeCsv(header, uniqueRun, '250');
    const sourcePath = join(tempDirectory!, 'idempotent.csv');
    await writeFile(sourcePath, content, 'utf8');
    const hash = createHash('sha256').update(content, 'utf8').digest('hex');
    sourceHashes.push(hash);

    const preview = await importProductionFile(sourcePath, { dryRun: true });
    const first = await importProductionFile(sourcePath, { dryRun: false, pool: pool! });
    const second = await importProductionFile(sourcePath, { dryRun: false, pool: pool! });
    const batches = await pool!.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM public.import_batches WHERE source_sha256 = $1',
      [hash]
    );

    expect(preview.sourceSha256).toBe(first.sourceSha256);
    expect(preview.insertedRows).toBe(first.insertedRows);
    expect(preview.skippedRows).toBe(first.skippedRows);
    expect(first.insertedRows).toBe(1);
    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(second.insertedRows).toBe(0);
    expect(batches.rows[0]?.count).toBe('1');
  });

  it('rolls back the batch when PostgreSQL rejects an oversized numeric row', async () => {
    const header = fixture.split(/\r?\n/, 1)[0]!;
    const runPrefix = `IMPORT-ROLLBACK-${randomBytes(8).toString('hex')}`;
    const first = makeCsv(header, `${runPrefix}-VALID`, '250').trimEnd();
    const overflow = makeCsv(header, `${runPrefix}-OVERFLOW`, '999999999999999999999999999999999999999').trimEnd().split(/\r?\n/)[1]!;
    const content = `${first}\n${overflow}\n`;
    const sourcePath = join(tempDirectory!, 'rollback.csv');
    await writeFile(sourcePath, content, 'utf8');
    const hash = createHash('sha256').update(content, 'utf8').digest('hex');
    sourceHashes.push(hash);

    await expect(importProductionFile(sourcePath, { dryRun: false, pool: pool! })).rejects.toThrow();
    const batches = await pool!.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM public.import_batches WHERE source_sha256 = $1',
      [hash]
    );

    expect(batches.rows[0]?.count).toBe('0');
  });
});

