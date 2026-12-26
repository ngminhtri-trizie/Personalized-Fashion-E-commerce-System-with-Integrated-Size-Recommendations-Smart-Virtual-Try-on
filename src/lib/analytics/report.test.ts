import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate, type Visit, campaigns, collections } from "./mock";
import { sequence, steps, summarize } from "./report";

test("events must be ordered and repeat views count once", () => {
  assert.equal(
    sequence(
      [
        "purchase",
        "product_view",
        "product_view",
        "add_to_cart",
        "try_on_completed",
      ],
      steps,
    ),
    2,
  );
});
test("direct and try-on sales, approved refund and failed payment", () => {
  const visit: Visit = {
    day: "2025-12-02",
    campaign: campaigns[0],
    collection: collections[0],
    product: "P",
    size: "M",
    customer: 1,
    order: "A",
    amount: 200000,
    delivered: 1,
    returned: 0,
    reason: "",
    events: [
      "product_view",
      "try_on_completed",
      "add_to_cart",
      "begin_checkout",
      "purchase",
    ],
  };
  const result = summarize(
    [
      visit,
      {
        ...visit,
        order: "B",
        events: visit.events.filter((e) => e !== "try_on_completed"),
        returned: 1,
        reason: "Chật",
      },
      {
        ...visit,
        order: "C",
        events: visit.events.slice(0, -1),
        amount: 0,
        delivered: 0,
      },
    ],
    ["2025-12-02"],
    "2025-12",
    "",
    "",
  );
  assert.deepEqual(result.funnel, [3, 2, 2, 1]);
  assert.equal(result.direct, 1);
  assert.equal(result.revenue, 200000);
  assert.equal(result.paid, 2);
  assert.equal(result.attempts, 3);
  assert.equal(result.delivered, 2);
  assert.equal(result.returned, 1);
  assert.equal(result.items[0].cells[1].returns[0].order, "B");
  assert.equal(result.segments[1].value, 1);
  assert.equal(result.timeline[1].logins, 1);
});
test("every combination reconciles with daily revenue and both purchase paths", () => {
  const { visits, failures } = simulate();
  for (const month of ["", "2025-09", "2025-10", "2025-11", "2025-12"])
    for (const collection of ["", ...collections])
      for (const campaign of ["", ...campaigns]) {
        const r = summarize(visits, failures, month, collection, campaign);
        assert.equal(r.direct + r.funnel[3], r.paid);
        assert.equal(
          r.timeline.reduce((sum, p) => sum + p.revenue, 0),
          r.revenue,
        );
        assert.ok(r.returned <= r.delivered);
        assert.equal(
          r.visits,
          visits.filter(
            (v) =>
              v.day.startsWith(month) &&
              (!collection || collection === v.collection) &&
              (!campaign || v.campaign === campaign),
          ).length,
        );
      }
});

import { validPeriod } from "./period";
import { dailyCsv } from "./csv";
test("calendar boundaries, inclusive dates, RFM and CSV totals", () => {
  assert.equal(validPeriod({ from: "2025-09-31", to: "2025-10-01" }), false);
  assert.equal(validPeriod({ from: "2025-12-30", to: "2025-12-29" }), false);
  const range = { from: "2025-10-31", to: "2025-11-01" };
  assert.ok(validPeriod(range));
  const { visits, failures } = simulate();
  const r = summarize(visits, failures, range, "", "");
  assert.deepEqual(
    r.timeline.map((t) => t.day),
    [range.from, range.to],
  );
  assert.ok(r.members.length > 0);
  assert.ok(r.members.every((m) => m.r === 1 || m.r === 0));
  assert.equal(
    r.members.reduce((s, m) => s + m.m, 0),
    r.revenue,
  );
  assert.equal(
    r.members.reduce((s, m) => s + m.f, 0),
    r.paid,
  );
  const csv = dailyCsv(r, "", "").split("\r\n");
  assert.equal(csv.length, 3);
  assert.equal(
    csv.slice(1).reduce((sum, line) => sum + Number(line.split(",")[3]), 0),
    r.revenue,
  );
});
