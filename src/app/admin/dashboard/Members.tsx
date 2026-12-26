import { useEffect, useRef } from "react";
import type { Report } from "@/lib/analytics/report";

export function Members({
  report,
  group,
  close,
}: {
  report: Report;
  group: string;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const members = report.members.filter((m) => m.group === group);
  return (
    <dialog ref={ref} aria-labelledby="group-title" onClose={close}>
      <div className="row">
        <h2 id="group-title">
          {group} · {members.length} khách
        </h2>
        <button onClick={() => ref.current?.close()}>Đóng ×</button>
      </div>
      <p>
        Sắp xếp theo chi tiêu ròng giảm dần. Số ngày tính từ lần mua gần nhất
        đến cuối kỳ.
      </p>
      <div className="members">
        <table>
          <thead>
            <tr>
              <th>Mã khách</th>
              <th>R · Ngày</th>
              <th>F · Đơn</th>
              <th>M · Chi ròng (₫)</th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => (
              <tr key={m.id}>
                <td>{m.id}</td>
                <td>{m.r}</td>
                <td>{m.f}</td>
                <td>{m.m.toLocaleString("vi-VN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  );
}
