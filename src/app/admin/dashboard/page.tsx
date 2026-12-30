import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { analyticsAccess } from "@/lib/analytics/access";
import Dashboard from "./Dashboard";
import "./dashboard.css";

export const metadata = {
  title: "Phân tích kinh doanh | Fashion Fit",
  robots: { index: false },
};
async function ReportPage() {
  const access = await analyticsAccess(await headers());
  if (access === 401) redirect("/login");
  if (access === 403) redirect("/products");
  if (access === 503) return <p>Chưa cấu hình nguồn dữ liệu cho báo cáo.</p>;
  if (access !== "postgres")
    return <Dashboard databaseDemo={access === "demo"} />;
  const { db } = await import("@/lib/db");
  const { rows } = await db.query<{ collection: string }>(
    "SELECT DISTINCT collection FROM public.products ORDER BY collection",
  );
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  return (
    <Dashboard live={{ today, collections: rows.map((r) => r.collection) }} />
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Đang tải báo cáo…</p>}>
      <ReportPage />
    </Suspense>
  );
}
