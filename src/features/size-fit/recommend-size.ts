export type SizeRange = {
  size: string;
  minCm: number;
  maxCm: number;
};

type Recommendation =
  | { kind: "invalid" }
  | { kind: "no-match" }
  | { kind: "matched"; sizes: SizeRange[] };

export function recommendSize(input: string, ranges: SizeRange[]): Recommendation {
  const text = input.trim();

  if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(text)) {
    return { kind: "invalid" };
  }

  const measurement = Number(text.replace(",", "."));
  if (measurement <= 0 || measurement > 300) {
    return { kind: "invalid" };
  }

  const matches = ranges.filter(
    (range) => measurement >= range.minCm && measurement <= range.maxCm,
  );

  if (!matches.length) return { kind: "no-match" };

  const distanceFromCenter = ({ minCm, maxCm }: SizeRange) =>
    Math.abs(measurement - (minCm + maxCm) / 2);

  matches.sort((a, b) =>
    distanceFromCenter(a) - distanceFromCenter(b) || a.minCm - b.minCm,
  );

  return { kind: "matched", sizes: matches };
}
