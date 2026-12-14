GRANT USAGE ON SCHEMA public TO diecut_admin;

GRANT SELECT ON public.processes, public.machines, public.operators, public.materials
  TO diecut_admin;

REVOKE UPDATE, DELETE ON public.production_runs FROM PUBLIC, diecut_guest;
REVOKE UPDATE (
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
) ON public.production_runs FROM PUBLIC, diecut_guest;

GRANT UPDATE, DELETE ON public.production_runs TO diecut_admin;

DROP POLICY IF EXISTS production_runs_admin_update ON public.production_runs;
CREATE POLICY production_runs_admin_update
  ON public.production_runs
  FOR UPDATE TO diecut_admin
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS production_runs_admin_delete ON public.production_runs;
CREATE POLICY production_runs_admin_delete
  ON public.production_runs
  FOR DELETE TO diecut_admin
  USING (true);
