CREATE TABLE IF NOT EXISTS public.product_images (
    product_id integer PRIMARY KEY
        REFERENCES public.products(id) ON DELETE CASCADE,
    image_data bytea NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON public.product_images
TO fashion_fit_app;