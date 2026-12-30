export type Period = { from: string; to: string };
export function todayInVietnam() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
}
export function validPeriod({ from, to }: Period, limits: Period) {
  return (
    from >= limits.from &&
    from <= to &&
    to <= limits.to &&
    Date.parse(to) - Date.parse(from) < 366 * 86400000 &&
    [from, to].every(
      (day) =>
        /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().slice(0, 10) === day,
    )
  );
}
