import { analyticsAccess } from "@/lib/analytics/access";
import { validPeriod, monthPeriod } from "@/lib/analytics/period";
import { getReport } from "@/lib/analytics/repository";
import { campaigns, collections, months } from "@/lib/analytics/mock";

export async function GET(request: Request) {
  const access = await analyticsAccess(request.headers);
  if (typeof access === "number")
    return Response.json(
      {
        error: access === 503 ? "Chưa cấu hình báo cáo" : "Cần quyền quản trị",
      },
      { status: access },
    );
  const query = new URL(request.url).searchParams;
  const month = query.get("month") || "";
  const custom = query.has("from") || query.has("to");
  const range = { from: query.get("from") || "", to: query.get("to") || "" };
  const collection = query.get("collection") || "";
  const campaign = query.get("campaign") || "";
  if (
    access === "postgres"
      ? month ||
        campaign ||
        !validPeriod(range, { from: "2000-01-01", to: "9999-12-31" })
      : (custom && (month || !validPeriod(range))) ||
        (month && !months.includes(month)) ||
        (collection && !collections.includes(collection)) ||
        (campaign && !campaigns.includes(campaign))
  ) {
    return Response.json({ error: "Bộ lọc không hợp lệ" }, { status: 400 });
  }
  const report = await getReport(
    access,
    custom ? range : monthPeriod(month),
    collection,
    campaign,
  );
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
