import { PGlite } from "@electric-sql/pglite";
import { seedDemo } from "./seed";
import { todayInVietnam } from "../../src/lib/analytics/period";

// Only expose the generated schema in a new in-memory database.
export async function previewDatabase(today = todayInVietnam()) {
  const db = await PGlite.create();
  try {
    await seedDemo((sql, params) =>
      params ? db.query(sql, params) : db.exec(sql),
    );
    await db.exec(`
 ALTER SCHEMA public RENAME TO empty_store;
 ALTER SCHEMA analytics_demo RENAME TO public;
 ALTER TABLE orders ALTER COLUMN visit_id DROP NOT NULL;
 SELECT setval(pg_get_serial_sequence('orders','id'),max(id)) FROM orders;
 SELECT setval(pg_get_serial_sequence('products','id'),max(id)) FROM products;
 ALTER TABLE orders ADD COLUMN is_simulated boolean NOT NULL DEFAULT true;
 ALTER TABLE orders ALTER COLUMN is_simulated SET DEFAULT false;
 `);
    // Move the last day to yesterday while preserving all event and delivery intervals.
    const { rows } = await db.query<{ days: number }>(
      `SELECT $1::date-1-max((started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS days FROM visits`,
      [today],
    );
    const dates = {
      visits: ["started_at"],
      events: ["created_at"],
      orders: ["created_at", "delivered_at"],
      payments: ["updated_at", "expires_at"],
      returns: ["requested_at"],
      audit_logs: ["created_at"],
      '"user"': ['"createdAt"', '"updatedAt"'],
    };
    for (const [table, cols] of Object.entries(dates)) {
      const shift = cols
        .map((c) => c + "=" + c + " + $1::int * interval '24 hours'")
        .join(",");
      await db.query("UPDATE " + table + " SET " + shift, [rows[0].days]);
    }
    return db;
  } catch (error) {
    await db.close();
    throw error;
  }
}
