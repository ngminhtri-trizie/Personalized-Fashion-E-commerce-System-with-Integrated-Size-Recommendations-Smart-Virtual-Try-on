import type { Period } from "./period";
import { analyze } from "./insights";
export async function getReport(
  period: Period,
  collection: string,
  campaign = "",
) {
  const { db } = await import("../db");
  const client = await db.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const report = await analyze(
      async <T extends object>(sql: string, params: string[]) =>
        (await client.query<T>(sql, params)).rows,
      period,
      collection,
      campaign,
    );
    await client.query("COMMIT");
    return report;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
