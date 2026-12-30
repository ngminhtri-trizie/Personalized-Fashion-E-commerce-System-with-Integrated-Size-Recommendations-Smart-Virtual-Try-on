import { sizes, type Visit } from "./mock";

import { monthPeriod, type Period } from "./period";
export function sequence(events: string[], steps: string[]) {
  let matched = 0;
  for (const event of events) if (event === steps[matched]) matched++;
  return matched;
}
export const steps = [
  "product_view",
  "try_on_completed",
  "add_to_cart",
  "purchase",
];
export function summarize(
  visits: Visit[],
  failures: string[],
  period: Period | string,
  collection: string,
  campaign: string,
) {
  const { from, to } =
    typeof period === "string" ? monthPeriod(period) : period;
  const scope = visits.filter(
    (v) =>
      v.day >= from &&
      v.day <= to &&
      (!collection || v.collection === collection),
  );
  const rows = scope.filter((v) => !campaign || v.campaign === campaign);
  const asOf = Date.parse(to);
  const timeline = emptyTimeline({ from, to });
  for (const day of failures) {
    const point = timeline.get(day);
    if (point) point.logins++;
  }
  const funnel = [0, 0, 0, 0];
  let direct = 0,
    delivered = 0,
    returned = 0,
    paid = 0,
    revenue = 0,
    attempts = 0;
  const customers = new Map<number, { r: number; f: number; m: number }>();
  const items = new Map<
    string,
    {
      name: string;
      cells: {
        size: string;
        delivered: number;
        returns: { order: string; reason: string }[];
      }[];
    }
  >();
  const channels = new Map<
    string,
    { name: string; visits: number; paid: number }
  >();
  for (const v of scope) {
    const ch = channels.get(v.campaign) ?? {
      name: v.campaign,
      visits: 0,
      paid: 0,
    };
    ch.visits++;
    if (v.events.includes("purchase")) ch.paid++;
    channels.set(ch.name, ch);
  }
  for (const v of rows) {
    const level = sequence(v.events, steps);
    for (let i = 0; i < level; i++) funnel[i]++;
    const point = timeline.get(v.day)!;
    if (v.events.includes("begin_checkout")) {
      point.attempts++;
      attempts++;
    }
    if (!v.events.includes("purchase")) continue;
    if (!v.events.includes("try_on_completed")) direct++;
    paid++;
    point.paid++;
    const net = v.amount * (1 - v.returned);
    revenue += net;
    point.revenue += net;
    const customer = customers.get(v.customer) ?? { r: Infinity, f: 0, m: 0 };
    customer.r = Math.min(customer.r, (asOf - Date.parse(v.day)) / 86400000);
    customer.f++;
    customer.m += net;
    customers.set(v.customer, customer);
    if (!v.delivered) continue;
    delivered += v.delivered;
    returned += v.returned;
    if (!items.has(v.product))
      items.set(v.product, {
        name: v.product,
        cells: sizes.map((size) => ({ size, delivered: 0, returns: [] })),
      });
    const cell = items.get(v.product)!.cells[sizes.indexOf(v.size)];
    cell.delivered += v.delivered;
    if (v.returned) cell.returns.push({ order: v.order, reason: v.reason });
  }
  const { members, segments } = classify(customers);
  return {
    visits: rows.length,
    revenue,
    paid,
    attempts,
    delivered,
    returned,
    funnel,
    direct,
    members,
    segments,
    timeline: [...timeline.values()],
    channels: [...channels.values()],
    items: [...items.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "vi"),
    ),
  };
}
export type Report = ReturnType<typeof summarize>;

export function classify(
  customers: Map<number, { r: number; f: number; m: number }>,
) {
  const segments = ["VIP", "Trung thành", "Mới mua", "Có nguy cơ rời đi"].map(
    (name) => ({ name, value: 0 }),
  );
  const members = Array.from(customers, ([id, { r, f, m }]) => {
    const segment =
      segments[r > 45 ? 3 : f >= 3 && m >= 1500000 ? 0 : f >= 2 ? 1 : 2];
    segment.value++;
    return {
      id: "KH-" + String(id + 1).padStart(3, "0"),
      r,
      f,
      m,
      group: segment.name,
    };
  }).sort((a, b) => b.m - a.m);
  return { members, segments };
}
export function emptyTimeline({ from, to }: Period) {
  const asOf = Date.parse(to);
  const timeline = new Map<
    string,
    {
      day: string;
      revenue: number;
      paid: number;
      attempts: number;
      logins: number;
    }
  >();
  for (let date = Date.parse(from); date <= asOf; date += 86400000) {
    const day = new Date(date).toISOString().slice(0, 10);
    timeline.set(day, { day, revenue: 0, paid: 0, attempts: 0, logins: 0 });
  }
  return timeline;
}
