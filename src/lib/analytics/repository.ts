import type { Period } from "./period";
import { paymentSql, summarizePayments, type Payment } from "./postgres";

export async function getReport(period: Period, collection: string) {
  const { db } = await import("../db");
  const { rows } = await db.query<Payment>(paymentSql, [
    period.from,
    period.to,
    collection,
  ]);
  return summarizePayments(rows, period);
}
