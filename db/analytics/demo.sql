-- This script runs with search_path restricted to analytics_demo.
CREATE TABLE visits (
  visit_id integer PRIMARY KEY,
  started_at timestamptz NOT NULL,
  user_id text NOT NULL REFERENCES "user"(id),
  variant_id integer NOT NULL REFERENCES product_variants(id),
  utm_source text,
  utm_campaign text,
  device_type text NOT NULL
);
ALTER TABLE orders ADD COLUMN visit_id integer UNIQUE NOT NULL REFERENCES visits;
ALTER TABLE orders ADD COLUMN delivered_at timestamptz;
CREATE TABLE events (
  event_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visit_id integer NOT NULL REFERENCES visits,
  event_name text NOT NULL,
  created_at timestamptz NOT NULL,
  order_id integer REFERENCES orders,
  CHECK (event_name <> 'purchase' OR order_id IS NOT NULL)
);
CREATE UNIQUE INDEX one_purchase_per_order ON events(order_id) WHERE event_name='purchase';
CREATE INDEX events_in_order ON events(visit_id,created_at,event_id);
CREATE TABLE returns (
  order_id integer NOT NULL,
  variant_id integer NOT NULL,
  quantity integer NOT NULL CHECK (quantity>0),
  reason text NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','approved','rejected')),
  refund_vnd bigint NOT NULL CHECK (refund_vnd>=0),
  requested_at timestamptz NOT NULL,
  PRIMARY KEY(order_id,variant_id),
  FOREIGN KEY(order_id,variant_id) REFERENCES order_items(order_id,variant_id)
);
CREATE TABLE audit_logs (
  action text NOT NULL,
  created_at timestamptz NOT NULL
);

-- The input holds one row per visit. Only the normalized tables persist.
INSERT INTO "user"(id,name,email,"emailVerified",role,"createdAt","updatedAt")
SELECT 'demo-'||n, 'Khách '||n, 'demo-'||n||'@example.invalid',false,'customer',
       '2025-08-15 09:00+07','2025-08-15 09:00+07'
FROM generate_series(0,149) AS n;

INSERT INTO products(id,slug,name,collection,price_vnd) OVERRIDING SYSTEM VALUE
SELECT DISTINCT product_id, 'demo-'||product_id, product, collection, price FROM sample;
INSERT INTO product_variants(product_id,sku,color,size,stock_on_hand)
SELECT id, 'DEMO-'||id||'-'||s, substring(name from '[^ ]+$'), s, 20
FROM products CROSS JOIN unnest(ARRAY['S','M','L','XL']) AS s;

INSERT INTO visits
SELECT s.visit_id,s.started_at,'demo-'||s.customer,v.id,s.source,s.campaign,s.device
FROM sample s JOIN product_variants v ON v.product_id=s.product_id AND v.size=s.size;

INSERT INTO orders(id,request_id,customer_name,customer_email,shipping_address,total_vnd,status,
 created_at,fulfillment_status,user_id,visit_id,delivered_at) OVERRIDING SYSTEM VALUE
SELECT s.visit_id+10000,gen_random_uuid(),u.name,u.email,'Địa chỉ mô phỏng',s.price,
 CASE WHEN s.paid THEN 'paid' ELSE 'payment_failed' END,
 s.started_at+interval '6 minutes',
 CASE WHEN s.delivered THEN 'delivered' WHEN s.paid THEN 'shipped' ELSE 'new' END,
 u.id,s.visit_id,CASE WHEN s.delivered THEN s.started_at+interval '3 days' END
FROM sample s JOIN visits v USING(visit_id) JOIN "user" u ON u.id=v.user_id
WHERE 'begin_checkout'=ANY(s.events);

INSERT INTO order_items
SELECT o.id,v.variant_id,s.product,pv.color,s.size,s.price,1
FROM orders o JOIN visits v USING(visit_id) JOIN sample s USING(visit_id)
JOIN product_variants pv ON pv.id=v.variant_id;

INSERT INTO payments(order_id,provider_ref,amount_vnd,status,checkout_url,expires_at,updated_at)
SELECT o.id,'demo-'||o.id,o.total_vnd,CASE WHEN s.paid THEN 'paid' ELSE 'failed' END,
 'https://example.invalid',o.created_at+interval '15 minutes',o.created_at+interval '1 minute'
FROM orders o JOIN sample s USING(visit_id);

INSERT INTO events(visit_id,event_name,created_at,order_id)
SELECT s.visit_id,e.name,
 CASE WHEN e.name='purchase' THEN p.updated_at ELSE s.started_at+(e.seq-1)*interval '1 minute' END,
 CASE WHEN e.name='purchase' THEN o.id END
FROM sample s CROSS JOIN LATERAL unnest(s.events) WITH ORDINALITY e(name,seq)
LEFT JOIN orders o USING(visit_id) LEFT JOIN payments p ON p.order_id=o.id;

INSERT INTO returns
SELECT o.id,i.variant_id,1,s.reason,'approved',s.price,o.delivered_at+interval '2 days'
FROM sample s JOIN orders o USING(visit_id) JOIN order_items i ON i.order_id=o.id
WHERE s.returned;

-- Keep the event stream ordered for the funnel and count purchase only after payment.
CREATE VIEW visit_facts AS
WITH streams AS (
 SELECT e.visit_id,array_agg(e.event_name ORDER BY e.created_at,e.event_id) AS events
 FROM events e LEFT JOIN payments p ON p.order_id=e.order_id
 LEFT JOIN orders o ON o.id=p.order_id AND o.visit_id=e.visit_id
 WHERE e.event_name<>'purchase' OR (p.status='paid' AND o.status='paid')
 GROUP BY e.visit_id
)
SELECT (v.started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS visit_date,
 v.visit_id,coalesce(v.utm_source||' · '||v.utm_campaign,'Trực tiếp') AS campaign,
 pr.name AS product,pr.collection,pv.size,substr(v.user_id,6)::integer AS customer,
 coalesce('FF-'||o.id,'') AS "order",
 CASE WHEN p.status='paid' THEN p.amount_vnd::integer ELSE 0 END AS amount,
 CASE WHEN o.fulfillment_status='delivered' THEN i.quantity ELSE 0 END AS delivered,
 coalesce(r.quantity,0) AS returned,coalesce(r.reason,'') AS reason,streams.events
FROM visits v JOIN streams USING(visit_id)
JOIN product_variants pv ON pv.id=v.variant_id JOIN products pr ON pr.id=pv.product_id
LEFT JOIN orders o ON o.visit_id=v.visit_id LEFT JOIN payments p ON p.order_id=o.id
LEFT JOIN order_items i ON i.order_id=o.id AND i.variant_id=v.variant_id
LEFT JOIN returns r ON r.order_id=i.order_id AND r.variant_id=i.variant_id AND r.status='approved';
