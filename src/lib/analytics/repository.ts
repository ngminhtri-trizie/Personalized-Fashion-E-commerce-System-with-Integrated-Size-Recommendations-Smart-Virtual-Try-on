import type { Period } from "./period";
import { simulate } from "./mock";
import { summarize } from "./report";
import { paymentSql, summarizePayments, type Payment } from "./postgres";

export async function getReport(
  source: "postgres" | "mock",
  period: Period,
  collection: string,
  campaign: string,
) {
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
