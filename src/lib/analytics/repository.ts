import type { Period } from "./period";
import { simulate } from "./mock";
import { summarize } from "./report";

const sample = simulate();
export function getReport(
  period: Period,
  collection: string,
  campaign: string,
) {
  if ((process.env.ANALYTICS_DATA_SOURCE ?? "mock") !== "mock") return null;
  return summarize(
    sample.visits,
    sample.failures,
    period,
    collection,
    campaign,
  );
}
