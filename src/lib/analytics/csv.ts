import type { SalesReport } from "./postgres";
export function dailyCsv(report: SalesReport, collection: string) {
  const rows = [
    [
      "Ngày",
      "Bộ sưu tập",
      "Doanh thu (VND)",
      "Đơn đã thanh toán",
      "Giao dịch có kết quả",
      "Thanh toán lỗi",
    ],
    ...report.timeline.map((p) => [
      p.day,
      collection || "Tất cả",
      p.revenue,
      p.paid,
      p.attempts,
      p.attempts - p.paid,
    ]),
  ];
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) =>
            typeof cell === "number"
              ? cell
              : '"' +
                (/^[=+@\s-]/.test(cell) ? "'" + cell : cell).replaceAll(
                  '"',
                  '""',
                ) +
                '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
