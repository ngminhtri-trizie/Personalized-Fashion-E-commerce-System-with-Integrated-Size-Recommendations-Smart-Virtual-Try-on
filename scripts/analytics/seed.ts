import { readFileSync } from "node:fs";
import { products, simulate } from "../../src/lib/analytics/mock";

export type Run = (sql: string, values?: unknown[]) => Promise<unknown>;
export async function seedDemo(run: Run) {
  const { visits, failures } = simulate();
  const rows = visits.map((v, i) => {
    const [source, campaign] = v.campaign.split(" · ");
    const product = products.indexOf(v.product);
    return {
      visit_id: i + 1,
      customer: v.customer,
      product_id: product + 1,
      product: v.product,
      collection: v.collection,
      size: v.size,
      price: (199 + 50 * (product % 14)) * 1000,
      events: v.events,
      reason: v.reason,
      paid: v.amount > 0,
      delivered: !!v.delivered,
      returned: !!v.returned,
      started_at:
        v.day +
        "T" +
        String(8 + (i % 14)).padStart(2, "0") +
        ":" +
        String(i % 60).padStart(2, "0") +
        ":00+07:00",
      source: campaign ? source : null,
      campaign: campaign ?? null,
      device: i % 3 ? "mobile" : "desktop",
    };
  });
  await run("BEGIN");
  try {
    await run("CREATE SCHEMA analytics_demo");
    await run("SET LOCAL search_path TO analytics_demo");
    // Reuse the five store migrations in a private namespace and a single transaction.
    for (const name of [
      "001_catalog",
      "002_orders",
      "003_auth",
      "004_fulfillment",
      "005_payments",
    ]) {
      const sql = readFileSync("db/migrations/" + name + ".sql", "utf8")
        .replace(/^(BEGIN|COMMIT);/gm, "")
        .replaceAll("public.", "analytics_demo.");
      await run(sql);
    }
    await run(
      `CREATE TEMP TABLE sample ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset($1::jsonb)
 AS s(visit_id int,customer int,product_id int,product text,collection text,size text,price int,events text[],reason text,
 paid boolean,delivered boolean,returned boolean,started_at timestamptz,source text,campaign text,device text)`,
      [JSON.stringify(rows)],
    );
    await run(readFileSync("db/analytics/demo.sql", "utf8"));
    await run(
      `INSERT INTO audit_logs SELECT 'login_failed',(d::date+time '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' FROM unnest($1::text[]) AS d`,
      [failures],
    );
    await run("COMMIT");
  } catch (error) {
    await run("ROLLBACK");
    throw error;
  }
}
