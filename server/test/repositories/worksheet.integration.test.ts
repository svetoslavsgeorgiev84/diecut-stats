import { randomBytes, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { importWorksheet } from '../../src/repositories/worksheet';
import { runMigrations } from '../../src/db/migrate';
import { withDatabaseRole } from '../../src/db/withDatabaseRole';
import { listProductionRuns } from '../../src/repositories/productionRuns';
import { sampleSheet } from '../worksheetFixture';

describe.skipIf(!process.env.TEST_DATABASE_URL)('PostgreSQL 17 OCR', () => {
  it('записва целия лист веднъж, отменя частичен запис и изолира гостите', async () => {
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const materialId = randomUUID();
    const hashes = Array.from({ length: 3 }, () => randomBytes(32).toString('hex'));
    const sheet = sampleSheet();
    sheet.sha256 = hashes[0];
    const row = { ...sheet.rows[0], materialId };
    sheet.rows = Array.from({ length: 6 }, (_, i) => ({ ...row, line: i + 1, mount: String(i + 1) }));
    Object.assign(sheet.rows[5], { setupOnly: true, run: '', sheets: '' });
    Object.assign(sheet.rows[4], { setup: '', setupSheets: '', mySetup: false });
    await runMigrations(pool);
    try {
      await pool.query('INSERT INTO public.materials (id,name) VALUES ($1,$2)', [
        materialId,
        'OCR-' + materialId,
      ]);
      const attempts = await Promise.all([importWorksheet(sheet, pool), importWorksheet(sheet, pool)]);
      expect(attempts).toContainEqual({ status: 'saved', count: 6 });
      expect(attempts).toContainEqual({ status: 'alreadySaved' });
      const { rows } = await pool.query(
        `SELECT r.*, s.document_bytes, s.verification_status FROM public.production_runs r
         JOIN public.ocr_scans s ON r.ocr_scan_id = s.id WHERE s.document_sha256 = $1 ORDER BY r.ocr_row`,
        [sheet.sha256]
      );
      expect(rows).toHaveLength(6);
      expect(new Set(rows.map((r) => r.run_number)).size).toBe(6);
      expect(rows[0]).toMatchObject({
        source_type: 'ocr',
        order_number: '007784 М1',
        die_number: 'К02741',
        setup_sheets: 150,
        setup_minutes: 30,
        sheets: '4000.000',
        run_duration_hours: '2.00000',
        reported_duration_hours: '2.50000',
        document_bytes: null,
        verification_status: 'verified',
      });
      expect(rows[4]).toMatchObject({
        setup_minutes: null,
        setup_sheets: null,
        reported_duration_hours: '2.00000',
      });
      expect(rows[5]).toMatchObject({
        reported_run_count: '0.000',
        sheets: null,
        run_duration_hours: null,
        reported_duration_hours: '0.50000',
      });
      const filters = { materialId };
      const admin = await listProductionRuns(filters, 'admin', pool);
      expect(admin.records).toContainEqual(
        expect.objectContaining({ orderNumber: '007784 М1', setupMinutes: 30, setupSheets: 150 })
      );
      const guest = await listProductionRuns(filters, 'guest', pool);
      expect(guest.records).toHaveLength(6);
      guest.records.forEach((r) => {
        expect(r.orderNumber).toBeNull();
        expect(r.ocrConfidence).toBeNull();
        expect(r).not.toHaveProperty('setupSheets');
      });
      for (const sql of [
        'SELECT * FROM public.ocr_scans',
        'SELECT ocr_scan_id FROM public.production_runs',
        'SELECT ocr_confidence FROM public.production_runs',
        'SELECT order_number FROM public.production_runs',
      ]) {
        await expect(withDatabaseRole('guest', (client) => client.query(sql), pool)).rejects.toMatchObject({
          code: '42501',
        });
      }
      const repeat = { ...sheet, sha256: hashes[1] };
      expect(await importWorksheet(repeat, pool)).toEqual({
        status: 'duplicates',
        lines: [1, 2, 3, 4, 5, 6],
      });
      expect(await importWorksheet({ ...repeat, acceptDuplicates: true }, pool)).toEqual({
        status: 'saved',
        count: 6,
      });
      // Предизвикваме нарушение на UNIQUE на втория ред под нивото на HTTP проверката.
      await expect(
        importWorksheet({ ...sheet, sha256: hashes[2], acceptDuplicates: true, rows: [row, row] }, pool)
      ).rejects.toMatchObject({ code: '23505' });
      expect(
        (await pool.query('SELECT id FROM public.ocr_scans WHERE document_sha256 = $1', [hashes[2]])).rowCount
      ).toBe(0);
      expect(
        (await pool.query('SELECT id FROM public.production_runs WHERE material_id = $1', [materialId]))
          .rowCount
      ).toBe(12);
    } finally {
      await pool.query('DELETE FROM public.production_runs WHERE material_id = $1', [materialId]);
      await pool.query('DELETE FROM public.ocr_scans WHERE document_sha256 = ANY($1::text[])', [hashes]);
      await pool.query('DELETE FROM public.materials WHERE id = $1', [materialId]);
      await pool.end();
    }
  });
});
