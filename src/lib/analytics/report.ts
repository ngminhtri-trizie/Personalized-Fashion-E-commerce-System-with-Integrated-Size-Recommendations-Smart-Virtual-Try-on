import type { Period } from "./period";
export function classify(
  customers: Map<number, { r: number; f: number; m: number }>,
) {
  const segments = ["VIP", "Trung thành", "Mới mua", "Có nguy cơ rời đi"].map(
    (name) => ({ name, value: 0 }),
  );
  const members = Array.from(customers, ([id, { r, f, m }]) => {
    const segment =
      segments[r > 45 ? 3 : f >= 3 && m >= 1500000 ? 0 : f >= 2 ? 1 : 2];
    segment.value++;
    return {
      id: "KH-" + String(id + 1).padStart(3, "0"),
      r,
      f,
      m,
      group: segment.name,
    };
  }).sort((a, b) => b.m - a.m);
  return { members, segments };
}
export function emptyTimeline({ from, to }: Period) {
  const asOf = Date.parse(to);
  const timeline = new Map<
    string,
    {
      day: string;
      revenue: number;
      paid: number;
      attempts: number;
    }
  >();
  for (let date = Date.parse(from); date <= asOf; date += 86400000) {
    const day = new Date(date).toISOString().slice(0, 10);
    timeline.set(day, { day, revenue: 0, paid: 0, attempts: 0 });
  }
  return timeline;
}
