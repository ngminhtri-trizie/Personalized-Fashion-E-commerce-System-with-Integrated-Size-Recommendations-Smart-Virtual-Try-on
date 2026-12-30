ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS fulfillment_status text NOT NULL DEFAULT 'new'
CHECK (fulfillment_status IN ('new', 'processing', 'shipped', 'delivered'));
