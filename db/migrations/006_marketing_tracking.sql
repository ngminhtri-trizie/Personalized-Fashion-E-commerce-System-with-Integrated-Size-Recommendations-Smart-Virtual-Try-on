BEGIN;

CREATE TABLE public.visits (
    visit_id UUID PRIMARY KEY,
    user_id TEXT REFERENCES public."user"(id) ON DELETE SET NULL,
    utm_source VARCHAR(120),
    utm_medium VARCHAR(120),
    utm_campaign VARCHAR(120),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.orders
ADD COLUMN visit_id UUID REFERENCES public.visits(visit_id)
ON DELETE SET NULL;

CREATE TABLE public.events (
    event_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    event_key UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    visit_id UUID NOT NULL REFERENCES public.visits(visit_id)
        ON DELETE CASCADE,
    event_name TEXT NOT NULL CHECK (
        event_name IN (
            'page_view',
            'lookbook_product_click',
            'product_view',
            'size_recommendation_used',
            'try_on_completed',
            'add_to_cart',
            'begin_checkout',
            'purchase'
        )
    ),
    product_id INTEGER REFERENCES public.products(id),
    variant_id INTEGER REFERENCES public.product_variants(id),
    order_id INTEGER REFERENCES public.orders(id),
    page_path VARCHAR(300),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (event_name <> 'purchase' OR order_id IS NOT NULL)
);

CREATE INDEX idx_visits_started_at
ON public.visits(started_at);

CREATE INDEX idx_events_visit_time
ON public.events(visit_id, created_at, event_id);

CREATE INDEX idx_events_name
ON public.events(event_name);

CREATE INDEX idx_orders_visit_id
ON public.orders(visit_id);

CREATE UNIQUE INDEX idx_one_purchase_per_order
ON public.events(order_id)
WHERE event_name = 'purchase';

COMMIT;