CREATE TABLE IF NOT EXISTS public.processes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  measurement_unit text NOT NULL CHECK (btrim(measurement_unit) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT processes_code_format CHECK (code ~ '^[a-z][a-z0-9_]*$')
);

CREATE TABLE IF NOT EXISTS public.machines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id uuid NOT NULL REFERENCES public.processes(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (btrim(name) <> ''),
  normalized_name text GENERATED ALWAYS AS (lower(btrim(name))) STORED,
  supports_pallet_loading boolean,
  supports_waste boolean,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT machines_process_name_unique UNIQUE (process_id, normalized_name),
  CONSTRAINT machines_id_process_unique UNIQUE (id, process_id)
);

CREATE TABLE IF NOT EXISTS public.operators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (btrim(code) <> ''),
  display_name text NOT NULL CHECK (btrim(display_name) <> ''),
  default_shift smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT operators_default_shift_check CHECK (default_shift IS NULL OR default_shift IN (1, 2))
);

CREATE TABLE IF NOT EXISTS public.materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (btrim(name) <> ''),
  normalized_name text GENERATED ALWAYS AS (lower(btrim(name))) STORED UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_filename text NOT NULL CHECK (btrim(source_filename) <> ''),
  source_sha256 text NOT NULL UNIQUE,
  source_type text NOT NULL DEFAULT 'csv_import' CHECK (source_type = 'csv_import'),
  parsed_row_count integer NOT NULL DEFAULT 0 CHECK (parsed_row_count >= 0),
  inserted_row_count integer NOT NULL DEFAULT 0 CHECK (inserted_row_count >= 0),
  skipped_row_count integer NOT NULL DEFAULT 0 CHECK (skipped_row_count >= 0),
  warning_count integer NOT NULL DEFAULT 0 CHECK (warning_count >= 0),
  imported_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_batches_sha256_check CHECK (source_sha256 ~ '^[0-9a-f]{64}$')
);

CREATE TABLE IF NOT EXISTS public.import_row_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  import_batch_id uuid NOT NULL REFERENCES public.import_batches(id) ON DELETE CASCADE,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  column_key text NOT NULL CHECK (btrim(column_key) <> ''),
  raw_value text NOT NULL DEFAULT '',
  reason_code text NOT NULL CHECK (btrim(reason_code) <> ''),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT import_row_issues_batch_row_column_reason_unique
    UNIQUE (import_batch_id, source_row_number, column_key, reason_code)
);

CREATE TABLE IF NOT EXISTS public.production_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  process_id uuid NOT NULL REFERENCES public.processes(id) ON DELETE RESTRICT,
  machine_id uuid NOT NULL,
  operator_id uuid REFERENCES public.operators(id) ON DELETE SET NULL,
  material_id uuid REFERENCES public.materials(id) ON DELETE SET NULL,
  production_date date,
  raw_date text,
  run_number text,
  reported_run_count numeric(12, 3) CHECK (reported_run_count IS NULL OR reported_run_count >= 0),
  order_number text,
  sheets numeric(16, 3) CHECK (sheets IS NULL OR sheets >= 0),
  run_duration_hours numeric(12, 5) CHECK (run_duration_hours IS NULL OR run_duration_hours >= 0),
  reported_duration_hours numeric(12, 5) CHECK (reported_duration_hours IS NULL OR reported_duration_hours >= 0),
  items_per_sheet numeric(12, 4) CHECK (items_per_sheet IS NULL OR items_per_sheet >= 0),
  is_setup_only boolean NOT NULL DEFAULT false,
  is_new_die boolean,
  has_pertinax boolean,
  is_my_setup boolean NOT NULL DEFAULT false,
  has_waste boolean NOT NULL DEFAULT false,
  is_laminate boolean NOT NULL DEFAULT false,
  is_pallet_loading boolean NOT NULL DEFAULT false,
  shift_number smallint,
  source_type text NOT NULL DEFAULT 'csv_import',
  ocr_confidence numeric(5, 4),
  notes text,
  source_row_number integer CHECK (source_row_number IS NULL OR source_row_number > 0),
  import_batch_id uuid REFERENCES public.import_batches(id) ON DELETE SET NULL,
  raw_source_row jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT production_runs_machine_process_fk
    FOREIGN KEY (machine_id, process_id) REFERENCES public.machines(id, process_id) ON DELETE RESTRICT,
  CONSTRAINT production_runs_shift_number_check CHECK (shift_number IS NULL OR shift_number IN (1, 2)),
  CONSTRAINT production_runs_source_type_check CHECK (source_type IN ('csv_import', 'manual', 'ocr')),
  CONSTRAINT production_runs_ocr_confidence_check
    CHECK (ocr_confidence IS NULL OR ocr_confidence BETWEEN 0 AND 1),
  CONSTRAINT production_runs_setup_only_check
    CHECK (NOT is_setup_only OR (production_date IS NOT NULL AND sheets IS NULL))
);

CREATE TABLE IF NOT EXISTS public.ocr_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  production_run_id uuid REFERENCES public.production_runs(id) ON DELETE SET NULL,
  original_filename text,
  document_mime_type text NOT NULL CHECK (btrim(document_mime_type) <> ''),
  document_bytes bytea NOT NULL CHECK (octet_length(document_bytes) > 0),
  document_sha256 text NOT NULL UNIQUE,
  extracted_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence numeric(5, 4),
  verification_status text NOT NULL DEFAULT 'pending',
  verification_actor text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ocr_scans_sha256_check CHECK (document_sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ocr_scans_confidence_check CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
  CONSTRAINT ocr_scans_verification_status_check
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  CONSTRAINT ocr_scans_verified_actor_check
    CHECK (verification_status <> 'verified' OR (verification_actor IS NOT NULL AND verified_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS production_runs_date_idx
  ON public.production_runs (production_date, source_row_number, id);
CREATE INDEX IF NOT EXISTS production_runs_machine_date_idx
  ON public.production_runs (machine_id, production_date, source_row_number);
CREATE INDEX IF NOT EXISTS production_runs_material_date_idx
  ON public.production_runs (material_id, production_date);
CREATE INDEX IF NOT EXISTS production_runs_order_number_idx
  ON public.production_runs (order_number) WHERE order_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS production_runs_import_batch_idx
  ON public.production_runs (import_batch_id, source_row_number);
CREATE INDEX IF NOT EXISTS import_row_issues_batch_row_idx
  ON public.import_row_issues (import_batch_id, source_row_number);
CREATE INDEX IF NOT EXISTS ocr_scans_status_created_idx
  ON public.ocr_scans (verification_status, created_at);
