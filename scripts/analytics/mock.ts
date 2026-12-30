export const months = ["2025-09", "2025-10", "2025-11", "2025-12"];
export const campaigns = [
  "Facebook · Công sở",
  "Email · Thu đông",
  "Google · Basic",
  "Trực tiếp",
];
export const collections = ["Công sở", "Basic", "Thu đông"];
export const sizes = ["S", "M", "L", "XL"];
const names = [
  "Sơ mi Oxford",
  "Quần âu",
  "Áo blazer",
  "Chân váy",
  "Sơ mi lụa",
  "Áo thun",
  "Áo polo",
  "Quần jeans",
  "Áo tank top",
  "Quần short",
  "Áo len",
  "Áo khoác",
  "Cardigan",
  "Áo hoodie",
  "Áo nỉ",
];
export const products = names.flatMap((name) =>
  ["kem", "đen", "xám", "nâu"].map((color) => name + " " + color),
);

export type Visit = {
  day: string;
  campaign: string;
  product: string;
  collection: string;
  size: string;
  customer: number;
  order: string;
  amount: number;
  delivered: number;
  returned: number;
  reason: string;
  events: string[];
};

// One ordered event stream per visit, one item and at most one payment attempt per order.
export function simulate() {
  let seed = 632;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const index = (length: number) => Math.floor(random() * length);
  const visits: Visit[] = [];
  const failures: string[] = [];
  for (let d = 0; d < 122; d++) {
    const day = new Date(Date.UTC(2025, 8, 1 + d)).toISOString().slice(0, 10);
    for (let n = index(5) + (d % 23 === 0 ? 8 : 0); n > 0; n--)
      failures.push(day);
    for (let n = 12 + index(12) + Math.floor(d / 14); n > 0; n--) {
      const campaign = index(4);
      const product = random() < 0.65 ? index(10) * 2 : index(60);
      const size = sizes[index(4)];
      const events = ["page_view"];
      if (random() < 0.88) {
        events.push("product_view");
        const tried = random() < 0.56;
        if (tried) events.push("try_on_completed");
        if (random() < (tried ? 0.54 : 0.32)) {
          events.push("add_to_cart");
          if (random() < [0.42, 0.63, 0.38, 0.32][campaign]) {
            events.push("begin_checkout");
            if (random() < 0.9) events.push("purchase");
          }
        }
      }
      const paid = events.includes("purchase");
      const delivered = Number(paid && d < 119);
      const returned = Number(
        delivered && d < 115 && random() < (size === "L" ? 0.24 : 0.075),
      );
      visits.push({
        day,
        campaign: campaigns[campaign],
        product: products[product],
        collection: collections[Math.floor(product / 20)],
        size,
        customer: Math.floor(random() ** 2 * 150),
        order: events.includes("begin_checkout")
          ? "FF-" + (10001 + visits.length)
          : "",
        amount: paid ? (199 + 50 * (product % 14)) * 1000 : 0,
        delivered,
        returned,
        reason: returned ? ["Chật", "Rộng", "Khác màu"][index(3)] : "",
        events,
      });
    }
  }
  return { visits, failures };
}
