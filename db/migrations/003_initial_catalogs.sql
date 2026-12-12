INSERT INTO public.processes (code, name, measurement_unit)
VALUES ('die_cutting', 'Щанцоване', 'sheets')
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    measurement_unit = EXCLUDED.measurement_unit;

INSERT INTO public.machines (process_id, name, supports_pallet_loading, supports_waste, sort_order)
SELECT process.id, seed.name, NULL, NULL, seed.sort_order
FROM public.processes AS process
CROSS JOIN (VALUES ('SH-1060SE', 0), ('МТ', 1), ('ГТ', 2)) AS seed(name, sort_order)
WHERE process.code = 'die_cutting'
ON CONFLICT (process_id, normalized_name) DO NOTHING;

INSERT INTO public.operators (code, display_name, default_shift)
VALUES ('С.А.', 'С.А.', NULL), ('А.И.', 'А.И.', NULL)
ON CONFLICT (code) DO NOTHING;
