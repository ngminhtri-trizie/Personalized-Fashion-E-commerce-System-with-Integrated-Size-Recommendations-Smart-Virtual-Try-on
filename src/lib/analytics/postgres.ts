import type { Period } from "./period";
import { classify, emptyTimeline } from "./report";

// One row per payment. Filter item revenue before grouping to avoid counting multi-line orders twice.
export function paymentQuery(tracking: boolean) {
  return `

 SELECT to_char(p.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,
 p.order_id, extract(epoch from p.updated_at)::float8 as paid_at,
 ${tracking ? "o.visit_id::text, t.utm_source, t.utm_campaign," : ""}
 p.status, o.user_id, o.fulfillment_status,
 CASE WHEN $3='' THEN p.amount_vnd ELSE sum(i.unit_price_vnd::bigint*i.quantity) END AS amount,
 sum(i.quantity) AS units
 FROM public.payments p
 JOIN public.orders o ON o.id=p.order_id
 ${tracking ? "LEFT JOIN public.visits t ON t.visit_id=o.visit_id" : ""}
 JOIN public.order_items i ON i.order_id=o.id
 JOIN public.product_variants v ON v.id=i.variant_id
 JOIN public.products product ON product.id=v.product_id
 WHERE p.updated_at >= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
 AND p.updated_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
 AND (p.status='failed' OR (p.status='paid' AND o.status='paid'))
 AND ($3='' OR product.collection=$3)
 GROUP BY p.order_id,o.id ${tracking ? ",t.utm_source,t.utm_campaign" : ""}
 ORDER BY p.updated_at,p.order_id`;
}
export const paymentSql = paymentQuery(false);
export type Payment = {
  day: string;
  status: "paid" | "failed";
  user_id: string | null;
  fulfillment_status: string;
  amount: string;
  units: string;
};

export function summarizePayments(rows: Payment[], period: Period) {
  const timeline = emptyTimeline(period);
  const ids = new Map<string, number>();
  const customers = new Map<number, { r: number; f: number; m: number }>();
  const stages = { new: 0, processing: 0, shipped: 0, delivered: 0 };
  let revenue = 0,
    paid = 0,
    delivered = 0;
  for (const row of rows) {
    const point = timeline.get(row.day)!;
    point.attempts++;
    if (row.status === "failed") continue;
    const amount = Number(row.amount);
    revenue += amount;
    paid++;
    point.paid++;
    point.revenue += amount;
    if (Object.hasOwn(stages, row.fulfillment_status))
      stages[row.fulfillment_status as keyof typeof stages]++;
    if (row.fulfillment_status === "delivered") delivered += Number(row.units);
    if (!row.user_id) continue;
    const key = ids.get(row.user_id) ?? ids.size;
    ids.set(row.user_id, key);
    const customer = customers.get(key) ?? { r: Infinity, f: 0, m: 0 };
    customer.r = Math.min(
      customer.r,
      (Date.parse(period.to) - Date.parse(row.day)) / 86400000,
    );
    customer.f++;
    customer.m += amount;
    customers.set(key, customer);
  }
  return {
    source: "postgres" as const,
    stages,
    revenue,
    paid,
    attempts: rows.length,
    delivered,
    ...classify(customers),
    timeline: [...timeline.values()],
  };
}
export type SalesReport = ReturnType<typeof summarizePayments>;
