import type { Pool, PoolClient } from 'pg';
import { getDatabasePool, withDatabaseRole } from '../db/withDatabaseRole.ts';
import { minutes, orderNumber, type ImportOutcome, type WorksheetImport } from '../../../shared/worksheet.ts';

export type WorksheetImportResult = ImportOutcome | { status: 'schemaNotReady' };

export async function hasWorksheetImportSchema(client: PoolClient): Promise<boolean> {
  const { rows } = await client.query<{ ready: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM pg_catalog.pg_attribute
       WHERE attrelid = to_regclass('public.admin_production_runs')
         AND attname = 'setup_minutes' AND attnum > 0 AND NOT attisdropped
     ) AS ready`
  );
  return rows[0]?.ready === true;
}

export function importWorksheet(sheet: WorksheetImport, pool?: Pool): Promise<WorksheetImportResult> {
  return withDatabaseRole<WorksheetImportResult>(
    'admin',
    async (client) => {
      if (!await hasWorksheetImportSchema(client)) return { status: 'schemaNotReady' };

      // Същото заключване като при ръчно въвеждане, включително за повторен опит.
      await client.query('SELECT pg_advisory_xact_lock($1)', [1145324373]);
      const prior = await client.query('SELECT id FROM public.ocr_scans WHERE document_sha256 = $1', [
        sheet.sha256,
      ]);
      if (prior.rowCount) return { status: 'alreadySaved' };

      const {
        rows: [ids],
      } = await client.query<{ process: string; machine: string; operator: string }>(
        `SELECT p.id AS process, m.id AS machine, o.id AS operator
       FROM public.processes p JOIN public.machines m ON m.process_id = p.id
       CROSS JOIN public.operators o
       WHERE p.code = 'die_cutting' AND m.name = 'SH-1060SE' AND o.code = $1 AND o.is_active`,
        [sheet.operator]
      );
      const materials = [...new Set(sheet.rows.map((r) => r.materialId.toLowerCase()))];
      const valid = await client.query('SELECT id FROM public.materials WHERE id = ANY($1::uuid[])', [
        materials,
      ]);
      if (!ids || valid.rowCount !== materials.length) return { status: 'invalidCatalog' };

      const rows = [...sheet.rows].sort((a, b) => a.line - b.line);
      if (!sheet.acceptDuplicates) {
        const orders = rows.map(orderNumber);
        const existing = await client.query<{ num: string }>(
          `SELECT upper(btrim(order_number)) AS num FROM public.production_runs
         WHERE production_date = $1 AND operator_id = $2 AND upper(btrim(order_number)) = ANY($3::text[])`,
          [sheet.date, ids.operator, orders]
        );
        const seen = new Set(existing.rows.map((r) => r.num));
        const lines = rows
          .filter(
            (r) =>
              seen.has(orderNumber(r)) ||
              orders.indexOf(orderNumber(r)) !== orders.lastIndexOf(orderNumber(r))
          )
          .map((r) => r.line);
        if (lines.length) return { status: 'duplicates', lines };
      }

      const {
        rows: [scan],
      } = await client.query<{ id: string }>(
        `INSERT INTO public.ocr_scans
       (document_sha256, extracted_fields, verification_status, verification_actor, verified_at)
       VALUES ($1, $2::jsonb, 'verified', 'admin', now()) RETURNING id`,
        [sheet.sha256, JSON.stringify({ template: sheet.code, lines: rows.map((r) => r.line) })]
      );
      const {
        rows: [next],
      } = await client.query<{ num: string }>(
        `SELECT coalesce(max(run_number::numeric), 0)::text AS num
       FROM public.production_runs WHERE run_number ~ '^[0-9]+$'`
      );
      let number = BigInt(next.num);
      for (const r of rows) {
        const setup = minutes(r.setup);
        const run = minutes(r.run);
        await client.query(
          `INSERT INTO public.production_runs (
          process_id, machine_id, operator_id, material_id, production_date, raw_date, run_number,
          order_number, die_number, die_complexity, shift_number, items_per_sheet,
          setup_minutes, setup_sheets, run_duration_hours, sheets, reported_duration_hours,
          is_setup_only, is_my_setup, reported_run_count, is_new_die, has_pertinax, has_waste,
          is_laminate, is_pallet_loading, source_type, ocr_scan_id, ocr_row, ocr_confidence
         ) VALUES ($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,
          $18,$19,$20,$21,$22,$23,$24,$25,'ocr',$26,$27,$28)`,
          [
            ids.process,
            ids.machine,
            ids.operator,
            r.materialId,
            sheet.date,
            sheet.date,
            String(++number),
            orderNumber(r),
            r.prefix + r.die || null,
            r.complexity || null,
            sheet.shift,
            r.items || null,
            setup,
            r.setupSheets || null,
            run === null ? null : run / 60,
            r.sheets || null,
            ((setup ?? 0) + (run ?? 0)) / 60,
            r.setupOnly,
            r.mySetup,
            r.setupOnly ? 0 : 1,
            r.newDie,
            r.pertinax,
            r.waste,
            r.laminate,
            r.pallet,
            scan.id,
            r.line,
            r.confidence,
          ]
        );
      }
      return { status: 'saved', count: rows.length };
    },
    pool ?? getDatabasePool()
  );
}
