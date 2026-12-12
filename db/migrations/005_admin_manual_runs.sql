GRANT INSERT (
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
  notes
) ON public.production_runs TO diecut_admin;

CREATE POLICY production_runs_admin_insert_manual
  ON public.production_runs
  FOR INSERT TO diecut_admin
  WITH CHECK (source_type = 'manual');
