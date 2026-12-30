import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { analyticsAccess } from "@/lib/analytics/access";
import { todayInVietnam } from "@/lib/analytics/period";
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
  const today = todayInVietnam();
  if (access === 503) {
    if (process.env.NODE_ENV !== "development")
      return <p>Không thể kết nối hệ thống quản trị.</p>;
    return <Dashboard today={today} collections={[]} unavailable />;
  }
  let collections: string[];
  try {
    const { db } = await import("@/lib/db");
    const { rows } = await db.query<{ collection: string }>(
      "SELECT DISTINCT collection FROM public.products ORDER BY collection",
    );
    collections = rows.map((r) => r.collection);
  } catch {
    return <Dashboard today={today} collections={[]} unavailable />;
  }
  return (
    <Dashboard
      today={today}
      collections={collections}
      preview={process.env.ANALYTICS_PREVIEW === "1"}
    />
  );
}
export default function Page() {
  return (
    <Suspense fallback={<p>Đang tải báo cáo…</p>}>
      <ReportPage />
    </Suspense>
  );
}
