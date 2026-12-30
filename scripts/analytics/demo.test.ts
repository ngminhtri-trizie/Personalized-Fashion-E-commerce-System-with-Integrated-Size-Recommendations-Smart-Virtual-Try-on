import { analyze, funnel } from "../../src/lib/analytics/insights";
import {
  paymentSql,
  summarizePayments,
  type Payment,
} from "../../src/lib/analytics/postgres";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { seedDemo } from "./seed";
import { demoReport } from "./demo";
import { campaigns, simulate } from "./mock";
import { summarize } from "./report";
import { bounds, monthPeriod } from "./period";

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

test("Báo cáo cửa hàng không lấy đơn từ schema mô phỏng khi bảng chính trống", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  for (const file of [
    "001_catalog",
    "002_orders",
    "003_auth",
    "004_fulfillment",
    "005_payments",
  ]) {
    await db.exec(readFileSync("db/migrations/" + file + ".sql", "utf8"));
  }
  await seedDemo((sql, values) =>
    values ? db.query(sql, values) : db.exec(sql),
  );
  const params = [bounds.from, bounds.to, ""];
  const result = await db.query(paymentSql, params);
  assert.deepEqual(result.rows, []);
  await db.exec(`
 INSERT INTO public.products(slug,name,collection,price_vnd) VALUES ('test','Test','A',100000);
 INSERT INTO public.product_variants(product_id,sku,color,size,stock_on_hand) VALUES (1,'T','X','M',2);
 INSERT INTO public.orders(request_id,customer_name,customer_email,shipping_address,total_vnd,status)
 VALUES(gen_random_uuid(),'Test','test@example.invalid','Test',200000,'paid');
 INSERT INTO public.order_items VALUES(1,1,'Test','X','M',100000,2);
 INSERT INTO public.payments(order_id,provider_ref,amount_vnd,status,checkout_url,expires_at,updated_at)
 VALUES(1,'test',200000,'paid','https://example.invalid',now(),'2025-09-30 18:00+00');
 `);
  const paid = await db.query<Payment>(paymentSql, params);
  assert.equal(paid.rows.length, 1);
  assert.equal(paid.rows[0].day, "2025-10-01");
  assert.equal(summarizePayments(paid.rows, bounds).revenue, 200000);
  assert.deepEqual(
    (await db.query(paymentSql, [bounds.from, bounds.to, "B"])).rows,
    [],
  );
  const read = async <T extends object>(sql: string, params: string[]) =>
    (await db.query<T>(sql, params)).rows;
  const initial = await analyze(read, bounds, "");
  assert.equal(initial.funnel, null);
  assert.equal(initial.refunds, false);
  assert.equal(initial.logins, null);
  assert.equal(initial.revenue, 200000);
  await db.exec(`
CREATE TABLE visits(visit_id text primary key,started_at timestamptz,variant_id int,utm_source text,utm_campaign text);
ALTER TABLE orders ADD COLUMN visit_id text REFERENCES visits;
CREATE TABLE events(event_id serial primary key,visit_id text,event_name text,created_at timestamptz);
CREATE TABLE returns(order_id int,variant_id int,status text,quantity int,reason text,refund_vnd bigint);
CREATE TABLE audit_logs(action text,created_at timestamptz);
INSERT INTO visits VALUES ('a','2025-10-01 00:01+07',1,'IG','Thu'),('b','2025-10-01 00:02+07',1,null,null);
INSERT INTO events(visit_id,event_name,created_at) SELECT 'a',name,'2025-10-01 00:03+07' FROM unnest(array['product_view','product_view','try_on_completed','add_to_cart']) name;
INSERT INTO events(visit_id,event_name,created_at) VALUES ('b','product_view','2025-10-01 00:04+07');
INSERT INTO "user"(id,name,email,"emailVerified",role) VALUES ('u','Test','u@example.invalid',true,'customer');
UPDATE orders SET visit_id='a',user_id='u',fulfillment_status='delivered',total_vnd=1000000;
UPDATE order_items SET quantity=10;
UPDATE payments SET amount_vnd=1000000;
INSERT INTO returns VALUES (1,1,'approved',2,'Size',200000),(1,1,'rejected',1,'X',100000);
INSERT INTO audit_logs VALUES ('login_failed','2025-10-01 00:04+07'),('login_success','2025-10-01 00:06+07');
`);
  const day = { from: "2025-10-01", to: "2025-10-01" };
  const full = await analyze(read, day, "A");
  assert.deepEqual(full.funnel, { counts: [2, 1, 1, 1], direct: 0 });
  assert.equal(full.paid, 1);
  assert.equal(full.revenue, 800000);
  assert.equal(full.members[0].m, 800000);
  assert.deepEqual(full.logins, [1]);
  assert.equal(full.cells[0].returned / full.cells[0].delivered, 0.2);
  assert.equal(full.cells[0].details.length, 1);
  const filtered = await analyze(read, day, "", JSON.stringify(["IG", "Thu"]));
  assert.deepEqual(filtered.funnel?.counts, [1, 1, 1, 1]);
  const unknown = await analyze(read, day, "", JSON.stringify([null, null]));
  assert.equal(unknown.paid, 0);
  assert.deepEqual(unknown.funnel?.counts, [1, 0, 0, 0]);
  assert.equal(
    (await analyze(read, { from: "2025-10-02", to: "2025-10-02" }, "")).paid,
    0,
  );
  assert.equal((await analyze(read, day, "B")).cells.length, 0);
});
test("Tách phiên mua trực tiếp, bỏ qua sự kiện sai thứ tự và sau thanh toán", () => {
  const base = { utm_source: null, utm_campaign: null };
  const orders = ["a", "b"].map((visit_id, i) => ({
    ...base,
    visit_id,
    order_id: i,
    status: "paid" as const,
    paid_at: 5,
    amount: "100",
    day: "2025-10-01",
    user_id: null,
    units: "1",
    fulfillment_status: "new",
  }));
  assert.deepEqual(
    funnel(
      [
        {
          ...base,
          visit_id: "a",
          events: [
            ["product_view", 1],
            ["add_to_cart", 2],
            ["try_on_completed", 6],
          ],
        },
        {
          ...base,
          visit_id: "b",
          events: [
            ["add_to_cart", 1],
            ["product_view", 2],
            ["try_on_completed", 3],
          ],
        },
      ],
      orders,
    ),
    { counts: [2, 1, 0, 0], direct: 1 },
  );
});

test("Bản thử hiển thị lịch sử và đơn mới trong cùng kỳ", async (t) => {
  const { previewDatabase } = await import("./preview-db");
  const db = await previewDatabase("2026-12-30");
  t.after(() => db.close());
  const read = async <T extends object>(sql: string, params: string[]) =>
    (await db.query<T>(sql, params)).rows;
  const period = { from: "2026-08-30", to: "2026-12-30" };
  const r = await analyze(read, period, "");
  assert.equal(r.paid, 442);
  assert.equal(r.attempts, 492);
  assert.equal(
    r.channels.reduce((n, c) => n + c.visits, 0),
    2633,
  );
  assert.equal(
    r.cells.reduce((n, c) => n + c.returned, 0),
    49,
  );
  assert.equal((r.funnel?.counts[3] ?? 0) + (r.funnel?.direct ?? 0), 442);
  assert.ok(r.logins?.length);
  await db.exec(`
 INSERT INTO orders(request_id,customer_name,customer_email,shipping_address,total_vnd,status)
 VALUES(gen_random_uuid(),'Test','customer@example.invalid','Test',200000,'paid');
 INSERT INTO order_items SELECT id,1,'Test','X','M',100000,2 FROM orders WHERE NOT is_simulated;
 INSERT INTO payments(order_id,provider_ref,amount_vnd,status,checkout_url,expires_at,updated_at)
 SELECT id,'test',200000,'paid','test',now(),'2026-12-30 10:00+07' FROM orders WHERE NOT is_simulated;
 `);
  const updated = await analyze(read, period, "");
  assert.equal(updated.paid, 443);
  assert.equal(updated.revenue, r.revenue + 200000);
  assert.equal(updated.funnel?.counts[3], r.funnel?.counts[3]);
});
