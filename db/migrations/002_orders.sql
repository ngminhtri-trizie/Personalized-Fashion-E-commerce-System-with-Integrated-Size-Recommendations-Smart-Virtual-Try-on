BEGIN;

CREATE TABLE IF NOT EXISTS public.orders (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id uuid NOT NULL UNIQUE,
    customer_name text NOT NULL,
    customer_email text NOT NULL,
    shipping_address text NOT NULL,
    total_vnd bigint NOT NULL CHECK (total_vnd > 0),
    status text NOT NULL DEFAULT 'pending_payment',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.order_items (
    order_id integer NOT NULL REFERENCES public.orders(id),
    variant_id integer NOT NULL REFERENCES public.product_variants(id),
    product_name text NOT NULL,
    color text NOT NULL,
    size text NOT NULL,
    unit_price_vnd integer NOT NULL CHECK (unit_price_vnd > 0),
    quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10),
    PRIMARY KEY (order_id, variant_id)
);

COMMIT;
