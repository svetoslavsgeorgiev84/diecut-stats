ALTER TABLE public.production_runs
  ADD COLUMN IF NOT EXISTS die_number text NULL,
  ADD COLUMN IF NOT EXISTS die_complexity text NULL;

DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.production_runs'::regclass
      AND conname = 'production_runs_die_complexity_check'
  ) THEN
    ALTER TABLE public.production_runs
      ADD CONSTRAINT production_runs_die_complexity_check
      CHECK (die_complexity IS NULL OR die_complexity IN ('standard', 'complex'));
  END IF;
END
$migration$;

CREATE INDEX IF NOT EXISTS idx_production_runs_die_number
  ON public.production_runs (die_number)
  WHERE die_number IS NOT NULL;

GRANT SELECT (die_number, die_complexity)
  ON public.production_runs TO diecut_guest;

GRANT INSERT (die_number, die_complexity)
  ON public.production_runs TO diecut_admin;

CREATE OR REPLACE VIEW public.guest_production_runs
  WITH (security_invoker = true)
AS
SELECT
  id,
  process_id,
  machine_id,
  operator_id,
  material_id,
  production_date,
  raw_date,
  run_number,
  reported_run_count,
  sheets,
  run_duration_hours,
  reported_duration_hours,
  items_per_sheet,
  is_setup_only,
  is_new_die,
  has_pertinax,
  is_my_setup,
  has_waste,
  is_laminate,
  is_pallet_loading,
  shift_number,
  source_type,
  ocr_confidence,
  notes,
  source_row_number,
  import_batch_id,
  created_at,
  updated_at,
  die_number,
  die_complexity
FROM public.production_runs;

CREATE OR REPLACE VIEW public.admin_production_runs
  WITH (security_invoker = true)
AS
SELECT
  id,
  process_id,
  machine_id,
  operator_id,
  material_id,
  production_date,
  raw_date,
  run_number,
  reported_run_count,
  order_number,
  sheets,
  run_duration_hours,
  reported_duration_hours,
  items_per_sheet,
  is_setup_only,
  is_new_die,
  has_pertinax,
  is_my_setup,
  has_waste,
  is_laminate,
  is_pallet_loading,
  shift_number,
  source_type,
  ocr_confidence,
  notes,
  source_row_number,
  import_batch_id,
  raw_source_row,
  created_at,
  updated_at,
  die_number,
  die_complexity
FROM public.production_runs;

GRANT SELECT ON public.guest_production_runs TO diecut_guest;
GRANT SELECT ON public.admin_production_runs TO diecut_admin;
