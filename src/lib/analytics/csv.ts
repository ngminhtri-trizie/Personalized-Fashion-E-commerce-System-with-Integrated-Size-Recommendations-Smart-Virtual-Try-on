import type { Report } from "./report";

export function dailyCsv(
  report: Report | import("./postgres").SalesReport,
  collection: string,
  campaign: string,
) {
  const live = "source" in report;
  const rows = [
    [
      "Ngày",
      "Bộ sưu tập",
      "Chiến dịch",
      live ? "Doanh thu (VND)" : "Doanh thu thuần (VND)",
      "Đơn đã thanh toán",
      "Lần thanh toán",
      "Lỗi thanh toán",
      "Lỗi đăng nhập toàn hệ thống",
      "Nguồn dữ liệu",
    ],
    ...report.timeline.map((p) => [
      p.day,
      collection || "Tất cả",
      live ? "" : campaign || "Tất cả",
      p.revenue,
      p.paid,
      p.attempts,
      p.attempts - p.paid,
      live ? "" : p.logins,
      live ? "Cửa hàng" : "Mô phỏng",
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
