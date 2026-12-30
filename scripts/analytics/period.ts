import { months } from "./mock";

import type { Period } from "../../src/lib/analytics/period";
export type { Period };
export function monthPeriod(month: string): Period {
  const [year, m] = (month || months[months.length - 1]).split("-").map(Number);
  return {
    from: (month || months[0]) + "-01",
    to: new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10),
  };
}
export const bounds = monthPeriod("");
