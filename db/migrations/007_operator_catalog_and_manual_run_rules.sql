ALTER TABLE public.operators
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

INSERT INTO public.operators (code, display_name, default_shift, is_active)
VALUES ('С.Г.', 'С.Г.', NULL, true), ('Г.И.', 'Г.И.', NULL, true)
ON CONFLICT (code) DO UPDATE
SET display_name = EXCLUDED.display_name,
    default_shift = EXCLUDED.default_shift,
    is_active = true;

UPDATE public.production_runs AS run
SET operator_id = NULL
WHERE run.operator_id IN (
  SELECT operator.id
  FROM public.operators AS operator
  WHERE operator.code IN ('С.А.', 'А.И.')
);

UPDATE public.operators
SET is_active = code IN ('С.Г.', 'Г.И.');
