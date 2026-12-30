import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizePayments, type Payment } from "./postgres";
import { dailyCsv } from "./csv";

const period = { from: "2026-12-30", to: "2026-12-31" };
const payment: Payment = {
  day: period.from,
  user_id: "internal-id",
  status: "paid",
  amount: "350000",
  units: "3",
  fulfillment_status: "delivered",
};

test("Tách giao dịch lỗi khỏi doanh thu, số lượng giao và RFM", () => {
  const r = summarizePayments(
    [payment, { ...payment, status: "failed" }],
    period,
  );
  assert.deepEqual(
    [r.paid, r.attempts, r.delivered, r.revenue],
    [1, 2, 3, 350000],
  );
  assert.deepEqual(r.stages, {
    new: 0,
    processing: 0,
    shipped: 0,
    delivered: 1,
  });
  assert.deepEqual(r.members, [
    { id: "KH-001", r: 1, f: 1, m: 350000, group: "Mới mua" },
  ]);
  assert.equal(r.timeline[1].paid, 0);
  assert.ok(!JSON.stringify(r).includes("internal-id"));
  const csv = dailyCsv(r, "").split("\r\n");
  assert.equal(csv.length, 3);
  assert.equal(
    csv.slice(1).reduce((sum, line) => sum + Number(line.split(",")[2]), 0),
    r.revenue,
  );
});
test("Gộp đơn theo tài khoản và giữ doanh thu đơn đã mất liên kết tài khoản", () => {
  const r = summarizePayments(
    [
      payment,
      { ...payment, day: period.to },
      { ...payment, user_id: null, fulfillment_status: "shipped" },
    ],
    period,
  );
  assert.equal(r.revenue, 1050000);
  assert.equal(r.delivered, 6);
  assert.equal(r.members.length, 1);
  assert.equal(r.members[0].f, 2);
  assert.equal(r.members[0].r, 0);
  assert.equal(r.members[0].m, 700000);
});
test("Kỳ không phát sinh giao dịch vẫn có đủ ngày", () => {
  const r = summarizePayments([], period);
  assert.equal(r.timeline.length, 2);
  assert.equal(r.attempts, 0);
  assert.equal(r.members.length, 0);
});
