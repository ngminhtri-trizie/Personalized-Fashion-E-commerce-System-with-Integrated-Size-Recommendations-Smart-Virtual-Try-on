import type { Report } from "./report";

export function dailyCsv(report: Report, collection: string, campaign: string) {
  const rows = [
    [
      "Ngày",
      "Bộ sưu tập",
      "Chiến dịch",
      "Doanh thu thuần (VND)",
      "Đơn đã thanh toán",
      "Lần thanh toán",
      "Lỗi thanh toán",
      "Lỗi đăng nhập toàn hệ thống",
      "Nguồn dữ liệu",
    ],
    ...report.timeline.map((p) => [
      p.day,
      collection || "Tất cả",
      campaign || "Tất cả",
      p.revenue,
      p.paid,
      p.attempts,
      p.attempts - p.paid,
      p.logins,
      "Mô phỏng",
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
              : '"' + cell.replaceAll('"', '""') + '"',
          )
          .join(","),
      )
      .join("\r\n")
  );
}
