-- Бланка V2, „В“ с едностранно каширане, включително при попълнен каталог.
INSERT INTO public.materials (name)
VALUES ('Велпапе каширано')
ON CONFLICT (normalized_name) DO NOTHING;
