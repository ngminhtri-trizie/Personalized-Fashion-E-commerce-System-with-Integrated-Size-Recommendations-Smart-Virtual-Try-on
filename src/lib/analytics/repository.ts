import { demoReport } from "./demo";
import type { Period } from "./period";
import { simulate } from "./mock";
import { summarize } from "./report";
import { paymentSql, summarizePayments, type Payment } from "./postgres";

export async function getReport(
  source: "postgres" | "mock" | "demo",
  period: Period,
  collection: string,
  campaign: string,
) {
  if (source === "demo") {
    const { db } = await import("../db");
    return demoReport(
      async <T extends object>(sql: string, params: string[]) =>
        (await db.query<T>(sql, params)).rows,
      period,
      collection,
      campaign,
    );
  }
  if (source === "postgres") {
    const { db } = await import("../db");
    const { rows } = await db.query<Payment>(paymentSql, [
      period.from,
      period.to,
      collection,
    ]);
    return summarizePayments(rows, period);
  }
  const sample = simulate();
  return summarize(
    sample.visits,
    sample.failures,
    period,
    collection,
    campaign,
  );
}
