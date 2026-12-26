import { months } from "./mock";

export type Period = { from: string; to: string };
export function monthPeriod(month: string): Period {
  const [year, m] = (month || months[months.length - 1]).split("-").map(Number);
  return {
    from: (month || months[0]) + "-01",
    to: new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10),
  };
}
export const bounds = monthPeriod("");
export function validPeriod({ from, to }: Period) {
  return (
    from >= bounds.from &&
    from <= to &&
    to <= bounds.to &&
    [from, to].every(
      (day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day,
    )
  );
}
