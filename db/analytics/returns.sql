-- Match by both keys of the order line. The denominator includes lines without a return.
WITH approved AS (
 SELECT order_id,variant_id,sum(quantity) AS qty,sum(refund_vnd) AS refund
 FROM analytics_demo.returns WHERE status='approved' GROUP BY order_id,variant_id
)
SELECT pr.id,pr.name,i.size,sum(i.quantity)::int AS delivered,
 sum(coalesce(a.qty,0))::int AS returned,
 round(100*sum(coalesce(a.qty,0))/nullif(sum(i.quantity),0),2) AS percent_returned,
 sum(coalesce(a.refund,0)) AS refund_vnd
FROM analytics_demo.orders o
JOIN analytics_demo.payments p ON p.order_id=o.id
JOIN analytics_demo.order_items i ON i.order_id=o.id
JOIN analytics_demo.product_variants pv ON pv.id=i.variant_id
JOIN analytics_demo.products pr ON pr.id=pv.product_id
JOIN analytics_demo.visits v ON v.visit_id=o.visit_id
LEFT JOIN approved a ON a.order_id=i.order_id AND a.variant_id=i.variant_id
WHERE o.fulfillment_status='delivered' AND o.status='paid' AND p.status='paid'
 AND (p.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date
 AND ($3='' OR pr.collection=$3)
 AND ($4='' OR coalesce(v.utm_source||' · '||v.utm_campaign,'Trực tiếp')=$4)
GROUP BY pr.id,pr.name,i.size;
