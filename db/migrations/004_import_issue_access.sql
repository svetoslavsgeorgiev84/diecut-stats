ALTER TABLE public.import_row_issues ENABLE ROW LEVEL SECURITY;

GRANT SELECT (
  id,
  import_batch_id,
  source_row_number,
  column_key,
  raw_value,
  reason_code
) ON public.import_row_issues TO diecut_guest, diecut_admin;

CREATE POLICY import_row_issues_guest_select
  ON public.import_row_issues FOR SELECT TO diecut_guest
  USING (
    EXISTS (
      SELECT 1
      FROM public.production_runs AS run
      WHERE run.import_batch_id = import_row_issues.import_batch_id
        AND run.source_row_number = import_row_issues.source_row_number
    )
  );

CREATE POLICY import_row_issues_admin_select
  ON public.import_row_issues FOR SELECT TO diecut_admin
  USING (true);
