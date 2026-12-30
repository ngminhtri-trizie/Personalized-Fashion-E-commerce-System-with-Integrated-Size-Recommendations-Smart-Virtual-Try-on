import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { seedDemo } from "./seed";
import { demoReport } from "../../src/lib/analytics/demo";
import { campaigns, simulate } from "../../src/lib/analytics/mock";
import { summarize } from "../../src/lib/analytics/report";
import { bounds, monthPeriod } from "../../src/lib/analytics/period";

test("Đối chiếu báo cáo PostgreSQL và dữ liệu mô phỏng", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  const run = async (sql: string, values?: unknown[]) =>
    values ? db.query(sql, values) : db.exec(sql);
  const read = async <T extends object>(sql: string, params: string[] = []) =>
    (await db.query<T>(sql, params)).rows;
  await db.exec(
    "CREATE TABLE public.orders(id integer PRIMARY KEY); INSERT INTO public.orders VALUES (42)",
  );
  await seedDemo(run);
  await assert.rejects(seedDemo(run), /already exists/);
  assert.deepEqual(await read("SELECT * FROM public.orders"), [{ id: 42 }]);
  const counts = await read(`SELECT
 (SELECT count(*) FROM analytics_demo.products) products,
 (SELECT count(*) FROM analytics_demo.product_variants) variants,
 (SELECT count(*) FROM analytics_demo."user") customers,
 (SELECT count(*) FROM analytics_demo.visits) visits,
 (SELECT count(*) FROM analytics_demo.orders) orders,
 (SELECT count(*) FROM analytics_demo.payments WHERE status='paid') paid,
 (SELECT count(*) FROM analytics_demo.returns) returns,
 (SELECT count(*) FROM analytics_demo.events) events`);
  assert.deepEqual(counts, [
    {
      products: 60,
      variants: 240,
      customers: 150,
      visits: 2633,
      orders: 492,
      paid: 442,
      returns: 49,
      events: 8296,
    },
  ]);
  const invalid =
    await read(`SELECT r.order_id FROM analytics_demo.returns r JOIN analytics_demo.order_items i USING(order_id,variant_id) JOIN analytics_demo.orders o ON o.id=i.order_id
 WHERE r.quantity>i.quantity OR o.delivered_at IS NULL OR r.requested_at<=o.delivered_at OR r.refund_vnd>i.quantity*i.unit_price_vnd`);
  assert.deepEqual(invalid, []);
  const { visits, failures } = simulate();
  for (const [period, collection, campaign] of [
    [bounds, "", ""],
    [monthPeriod("2025-10"), "Basic", ""],
    [bounds, "Công sở", campaigns[0]],
    [bounds, "", campaigns[3]],
    [{ from: "2025-09-01", to: "2025-09-01" }, "Basic", campaigns[1]],
  ] as const) {
    const r = await demoReport(read, period, collection, campaign);
    assert.deepEqual(
      r,
      summarize(visits, failures, period, collection, campaign),
    );
    const params = [period.from, period.to, collection, campaign];
    const [views, fittings, carts, purchases] = r.funnel;
    assert.deepEqual(
      await read(readFileSync("db/analytics/funnel.sql", "utf8"), params),
      [{ views, fittings, carts, purchases, direct: r.direct }],
    );
    const cells = await read<{
      name: string;
      size: string;
      delivered: number;
      returned: number;
    }>(readFileSync("db/analytics/returns.sql", "utf8"), params);
    assert.equal(
      cells.reduce((sum, c) => sum + c.delivered, 0),
      r.delivered,
    );
    assert.equal(
      cells.reduce((sum, c) => sum + c.returned, 0),
      r.returned,
    );
    for (const cell of cells) {
      const item = r.items
        .find((i) => i.name === cell.name)
        ?.cells.find((c) => c.size === cell.size);
      assert.equal(item?.delivered, cell.delivered);
      assert.equal(item?.returns.length, cell.returned);
    }
  }
});
