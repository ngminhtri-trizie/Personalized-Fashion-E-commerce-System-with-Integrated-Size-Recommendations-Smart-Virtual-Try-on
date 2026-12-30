BEGIN;

ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS user_id text REFERENCES public."user"(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.payments (
    order_id integer PRIMARY KEY REFERENCES public.orders(id),
    provider_ref text NOT NULL UNIQUE,
    amount_vnd bigint NOT NULL CHECK (amount_vnd > 0),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
    checkout_url text NOT NULL,
    provider_transaction text UNIQUE,
    expires_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMIT;
