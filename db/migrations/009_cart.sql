BEGIN;

CREATE TABLE IF NOT EXISTS public.cart_items (
    user_id TEXT NOT NULL
        REFERENCES public."user"(id)
        ON DELETE CASCADE,

    variant_id INTEGER NOT NULL
        REFERENCES public.product_variants(id)
        ON DELETE CASCADE,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    created_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL
        DEFAULT NOW(),

    PRIMARY KEY (user_id, variant_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.cart_items
TO fashion_fit_app;

COMMIT;