BEGIN;

CREATE TABLE public.return_requests (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    order_id INTEGER NOT NULL UNIQUE
        REFERENCES public.orders(id),

    request_type TEXT NOT NULL
        CHECK (request_type IN ('exchange', 'return')),

    reason TEXT NOT NULL
        CHECK (char_length(trim(reason)) BETWEEN 10 AND 1000),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'approved',
                'rejected',
                'completed'
            )
        ),

    admin_note TEXT,

    handled_by TEXT
        REFERENCES public."user"(id)
        ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_return_requests_status
ON public.return_requests(status);

CREATE INDEX idx_return_requests_created_at
ON public.return_requests(created_at);

GRANT SELECT, INSERT, UPDATE
ON public.return_requests
TO fashion_fit_app;

GRANT USAGE, SELECT
ON SEQUENCE public.return_requests_id_seq
TO fashion_fit_app;

COMMIT;