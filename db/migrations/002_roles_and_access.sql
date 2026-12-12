DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'diecut_guest') THEN
    EXECUTE 'CREATE ROLE diecut_guest NOLOGIN NOINHERIT NOBYPASSRLS';
  ELSE
    EXECUTE 'ALTER ROLE diecut_guest NOLOGIN NOINHERIT NOBYPASSRLS';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'diecut_admin') THEN
    EXECUTE 'CREATE ROLE diecut_admin NOLOGIN NOINHERIT NOBYPASSRLS';
  ELSE
    EXECUTE 'ALTER ROLE diecut_admin NOLOGIN NOINHERIT NOBYPASSRLS';
  END IF;
END
$roles$;

GRANT USAGE ON SCHEMA public TO diecut_guest, diecut_admin;

GRANT diecut_guest, diecut_admin TO CURRENT_USER;

GRANT SELECT ON public.processes, public.machines, public.operators, public.materials
  TO diecut_guest, diecut_admin;

GRANT SELECT (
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
  updated_at
) ON public.production_runs TO diecut_guest;
GRANT SELECT ON public.production_runs TO diecut_admin;

ALTER TABLE public.production_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY production_runs_guest_select
  ON public.production_runs FOR SELECT TO diecut_guest USING (true);
CREATE POLICY production_runs_admin_select
  ON public.production_runs FOR SELECT TO diecut_admin USING (true);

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
  updated_at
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
  updated_at
FROM public.production_runs;

GRANT SELECT ON public.guest_production_runs TO diecut_guest;
GRANT SELECT ON public.admin_production_runs TO diecut_admin;
