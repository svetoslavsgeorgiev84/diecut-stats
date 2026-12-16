-- Първо въвеждане и без предходен CSV импорт. Запазваме съществуващите каталози.
INSERT INTO public.materials (name)
SELECT name FROM (VALUES
  ('Хартия'), ('Картон'), ('Микровелпапе'), ('Микровелпапе каширано'),
  ('Микровелпапе 2х каширано'), ('Велпапе'), ('Велпапе каширано'),
  ('Велпапе 2х каширано'), ('Мукава'), ('Мукава каширана')
) AS available(name)
WHERE NOT EXISTS (SELECT 1 FROM public.materials);

-- Снимката остава на устройството. Съществуващите архиви не се променят.
ALTER TABLE public.ocr_scans
  ALTER COLUMN document_bytes DROP NOT NULL,
  ALTER COLUMN document_mime_type DROP NOT NULL,
  ADD CONSTRAINT ocr_document_pair CHECK ((document_bytes IS NULL) = (document_mime_type IS NULL));

ALTER TABLE public.production_runs
  ADD COLUMN ocr_scan_id uuid REFERENCES public.ocr_scans(id) ON DELETE RESTRICT,
  ADD COLUMN ocr_row smallint CHECK (ocr_row BETWEEN 1 AND 6),
  ADD COLUMN setup_sheets integer CHECK (setup_sheets >= 0),
  ADD COLUMN setup_minutes integer CHECK (setup_minutes > 0),
  ADD CONSTRAINT ocr_source CHECK (ocr_scan_id IS NULL OR (source_type = 'ocr' AND ocr_row IS NOT NULL)),
  ADD CONSTRAINT ocr_scan_line UNIQUE (ocr_scan_id, ocr_row);

ALTER TABLE public.ocr_scans ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ocr_scans FROM PUBLIC, diecut_guest;
GRANT SELECT (id, document_sha256, verification_status), INSERT
  (document_sha256, extracted_fields, verification_status, verification_actor, verified_at)
  ON public.ocr_scans TO diecut_admin;
CREATE POLICY ocr_admin_read ON public.ocr_scans FOR SELECT TO diecut_admin USING (true);
CREATE POLICY ocr_admin_insert ON public.ocr_scans FOR INSERT TO diecut_admin
  WITH CHECK (verification_status = 'verified' AND document_bytes IS NULL);
GRANT INSERT (ocr_scan_id, ocr_row, ocr_confidence, setup_sheets, setup_minutes)
  ON public.production_runs TO diecut_admin;
CREATE POLICY production_runs_admin_insert_ocr ON public.production_runs
  FOR INSERT TO diecut_admin WITH CHECK (
    source_type = 'ocr' AND ocr_row IS NOT NULL AND
    EXISTS (SELECT 1 FROM public.ocr_scans s WHERE s.id = ocr_scan_id AND s.verification_status = 'verified')
  );

-- Запазваме съществуващия ред на колоните и договорите на двата изгледа.
CREATE OR REPLACE VIEW public.admin_production_runs WITH (security_invoker = true) AS
SELECT id, process_id, machine_id, operator_id, material_id, production_date, raw_date, run_number,
  reported_run_count, order_number, sheets, run_duration_hours, reported_duration_hours,
  items_per_sheet, is_setup_only, is_new_die, has_pertinax, is_my_setup, has_waste, is_laminate,
  is_pallet_loading, shift_number, source_type, ocr_confidence, notes, source_row_number,
  import_batch_id, raw_source_row, created_at, updated_at, die_number, die_complexity,
  setup_sheets, setup_minutes
FROM public.production_runs;

CREATE OR REPLACE VIEW public.guest_production_runs WITH (security_invoker = true) AS
SELECT id, process_id, machine_id, operator_id, material_id, production_date, raw_date, run_number,
  reported_run_count, sheets, run_duration_hours, reported_duration_hours,
  items_per_sheet, is_setup_only, is_new_die, has_pertinax, is_my_setup, has_waste, is_laminate,
  is_pallet_loading, shift_number, source_type, NULL::numeric(5,4) AS ocr_confidence, notes,
  source_row_number, import_batch_id, created_at, updated_at, die_number, die_complexity
FROM public.production_runs;
REVOKE SELECT (ocr_confidence) ON public.production_runs FROM PUBLIC, diecut_guest;
