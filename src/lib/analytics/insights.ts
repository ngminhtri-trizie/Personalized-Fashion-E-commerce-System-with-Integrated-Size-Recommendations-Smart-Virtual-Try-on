import type { Period } from "./period";
import { paymentQuery, summarizePayments, type Payment } from "./postgres";

type Read = <T extends object>(sql: string, params: string[]) => Promise<T[]>;
type Attribution = {
  utm_source: string | null;
  utm_campaign: string | null;
  visit_id: string | null;
};
type Order = Payment & Attribution & { order_id: number; paid_at: number };
type Visit = Attribution & { events: [string, number][] | null };
type Detail = {
  order_id: number;
  variant_id: number;
  quantity: number;
  reason: string;
  refund_vnd: number;
};
type Line = {
  id: number;
  name: string;
  size: string;
  quantity: number;
  details: Detail[];
};
type Cell = Omit<Line, "quantity"> & { delivered: number; returned: number };

const windowSql = `>= ($1::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
 AND started_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')`;
const stream = `(SELECT json_agg(json_build_array(e.event_name,extract(epoch FROM e.created_at))
 ORDER BY e.created_at,e.event_id) FROM public.events e
 WHERE e.visit_id=t.visit_id AND e.created_at>=t.started_at
 AND e.created_at < (($2::date+1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
 AND e.event_name IN ('product_view','try_on_completed','add_to_cart'))`;
const linesSql = `
 SELECT p.id,p.name,i.size,i.quantity,
 coalesce(json_agg(json_build_object('order_id',r.order_id,'variant_id',r.variant_id,
 'quantity',r.quantity,'reason',r.reason,'refund_vnd',r.refund_vnd))
 FILTER (WHERE r.order_id IS NOT NULL),'[]') AS details
 FROM public.order_items i JOIN public.product_variants v ON v.id=i.variant_id
 JOIN public.products p ON p.id=v.product_id
 LEFT JOIN public.returns r ON r.order_id=i.order_id AND r.variant_id=i.variant_id AND r.status='approved'
 WHERE i.order_id=ANY($1::int[]) AND ($2='' OR p.collection=$2)
 GROUP BY i.order_id,i.variant_id,p.id ORDER BY p.name,p.id,i.size,i.order_id`;

function channel(row: Attribution) {
  const source = row.utm_source?.trim() || null,
    campaign = row.utm_campaign?.trim() || null;
  return {
    key: JSON.stringify([source, campaign]),
    label:
      (source || "Không rõ nguồn") +
      " · " +
      (campaign || "Không gắn chiến dịch"),
    visits: 0,
    paid: 0,
  };
}

export function funnel(visits: Visit[], orders: Order[]) {
  const payments = new Map<string, number>();
  for (const o of orders)
    if (o.visit_id && o.status === "paid")
      payments.set(
        o.visit_id,
        Math.max(payments.get(o.visit_id) ?? 0, o.paid_at),
      );
  const steps = ["product_view", "try_on_completed", "add_to_cart"];
  const counts = [0, 0, 0, 0];
  let direct = 0;
  for (const v of visits) {
    const paid = payments.get(v.visit_id ?? "");
    let stage = 0,
      cart = false,
      tried = false;
    for (const [name, time] of v.events ?? []) {
      if (paid !== undefined && time > paid) break;
      if (name === "try_on_completed") tried = true;
      if (stage > 0 && name === "add_to_cart") cart = true;
      if (name === steps[stage]) counts[stage++]++;
    }
    if (paid !== undefined && stage === 3) counts[3]++;
    if (paid !== undefined && cart && !tried) direct++;
  }
  return { counts, direct };
}

export async function analyze(
  read: Read,
  period: Period,
  collection: string,
  campaign = "",
) {
  const dates = [period.from, period.to];
  const columns = await read<{ col: string }>(
    `SELECT table_name||'.'||column_name AS col FROM information_schema.columns
 WHERE table_schema='public' AND table_name IN ('orders','visits','events','returns','audit_logs')`,
    [],
  );
  const names = new Set(columns.map((c) => c.col));
  const has = (table: string, fields: string) =>
    fields.split(" ").every((f) => names.has(table + "." + f));
  const tracking =
    has("orders", "visit_id") &&
    has("visits", "visit_id started_at utm_source utm_campaign");
  const events =
    tracking && has("events", "visit_id created_at event_id event_name");
  const refunds = has(
    "returns",
    "order_id variant_id status quantity reason refund_vnd",
  );
  const audit = has("audit_logs", "created_at action");
  const all = await read<Order>(paymentQuery(tracking), [...dates, collection]);
  const variants = has("visits", "variant_id");
  const visits =
    tracking && (!collection || variants)
      ? await read<Visit>(
          `
 SELECT t.visit_id::text,t.utm_source,t.utm_campaign,${events ? stream : "NULL"} AS events
 FROM public.visits t WHERE started_at ${windowSql}
 ${
   collection
     ? `AND EXISTS(SELECT 1 FROM public.product_variants v JOIN public.products p ON p.id=v.product_id
 WHERE v.id=t.variant_id AND p.collection=$3)`
     : ""
 }`,
          collection ? [...dates, collection] : dates,
        )
      : null;
  const channels = new Map<string, ReturnType<typeof channel>>();
  function group(row: Attribution) {
    const c = channel(row);
    if (!channels.has(c.key)) channels.set(c.key, c);
    return channels.get(c.key)!;
  }
  for (const v of visits ?? []) group(v).visits++;
  if (tracking) for (const o of all) if (o.status === "paid") group(o).paid++;
  const matches = (row: Attribution) =>
    !campaign || channel(row).key === campaign;
  const orders = all.filter(matches);
  const delivered = orders.filter(
    (o) => o.fulfillment_status === "delivered" && o.status === "paid",
  );
  const cells = new Map<string, Cell>();
  const amounts = new Map<number, number>();
  if (refunds && delivered.length) {
    const lines = await read<Line>(linesSql, [
      "{" + delivered.map((o) => o.order_id).join(",") + "}",
      collection,
    ]);
    for (const line of lines) {
      const key = JSON.stringify([line.id, line.size]);
      const cell: Cell = cells.get(key) ?? {
        id: line.id,
        name: line.name,
        size: line.size,
        delivered: 0,
        returned: 0,
        details: [],
      };
      cell.delivered += line.quantity;
      for (const detail of line.details) {
        cell.returned += detail.quantity;
        cell.details.push(detail);
        amounts.set(
          detail.order_id,
          (amounts.get(detail.order_id) ?? 0) + Number(detail.refund_vnd),
        );
      }
      cells.set(key, cell);
    }
  }
  const report = summarizePayments(
    orders.map((o) => ({
      ...o,
      amount: String(Number(o.amount) - (amounts.get(o.order_id) ?? 0)),
    })),
    period,
  );
  const logs = audit
    ? await read<{ day: string; n: number }>(
        `SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day,count(*)::int n
 FROM public.audit_logs WHERE action='login_failed' AND created_at ${windowSql.replace("started_at", "created_at")} GROUP BY 1`,
        dates,
      )
    : null;
  const daily = new Map(logs?.map((l) => [l.day, l.n]));
  const selected = visits?.filter(matches);
  return {
    ...report,
    refunds,
    cells: [...cells.values()],
    channels: tracking
      ? [...channels.values()].sort((a, b) => b.visits - a.visits)
      : [],
    visitsAvailable: !!visits,
    funnel:
      events && selected?.some((v) => v.events?.length)
        ? funnel(selected, orders)
        : null,
    logins: logs?.length
      ? report.timeline.map((p) => daily.get(p.day) ?? 0)
      : null,
  };
}
export type DashboardReport = Awaited<ReturnType<typeof analyze>>;
