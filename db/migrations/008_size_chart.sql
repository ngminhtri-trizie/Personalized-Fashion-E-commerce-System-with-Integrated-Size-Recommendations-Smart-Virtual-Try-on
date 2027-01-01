BEGIN;

ALTER TABLE public.size_charts
    ADD COLUMN IF NOT EXISTS fit_gender text,
    ADD COLUMN IF NOT EXISTS shoulder_cm numeric(5,1),
    ADD COLUMN IF NOT EXISTS chest_width_cm numeric(5,1),
    ADD COLUMN IF NOT EXISTS body_length_cm numeric(5,1),
    ADD COLUMN IF NOT EXISTS height_min_cm numeric(5,1),
    ADD COLUMN IF NOT EXISTS height_max_cm numeric(5,1),
    ADD COLUMN IF NOT EXISTS weight_min_kg numeric(5,1),
    ADD COLUMN IF NOT EXISTS weight_max_kg numeric(5,1);

GRANT SELECT, INSERT, UPDATE
ON public.size_charts
TO fashion_fit_app;

COMMIT;