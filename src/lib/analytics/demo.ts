import type { Visit } from "./mock";
import type { Period } from "./period";
import { summarize } from "./report";

export const visitsSql = `
 SELECT to_char(visit_date,'YYYY-MM-DD') AS day, campaign, product, collection, size, customer,
        "order", amount, delivered, returned, reason, events
 FROM analytics_demo.visit_facts
 WHERE visit_date BETWEEN $1::date AND $2::date AND ($3='' OR collection=$3)
 ORDER BY visit_id`;

export const failuresSql = `
 SELECT to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day
 FROM analytics_demo.audit_logs
 WHERE action='login_failed'
 AND (created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1::date AND $2::date`;

export async function demoReport(
  read: <T extends object>(sql: string, params: string[]) => Promise<T[]>,
  period: Period,
  collection: string,
  campaign: string,
) {
  const dates = [period.from, period.to];
  const [visits, failures] = await Promise.all([
    read<Visit>(visitsSql, [...dates, collection]),
    read<{ day: string }>(failuresSql, dates),
  ]);
  return summarize(
    visits,
    failures.map((f) => f.day),
    period,
    collection,
    campaign,
  );
}
