import { validPeriod, monthPeriod } from "@/lib/analytics/period";
import { getReport } from "@/lib/analytics/repository";
import { campaigns, collections, months } from "@/lib/analytics/mock";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const month = query.get("month") || "";
  const custom = query.has("from") || query.has("to");
  const range = { from: query.get("from") || "", to: query.get("to") || "" };
  const collection = query.get("collection") || "";
  const campaign = query.get("campaign") || "";
  if (
    (custom && (month || !validPeriod(range))) ||
    (month && !months.includes(month)) ||
    (collection && !collections.includes(collection)) ||
    (campaign && !campaigns.includes(campaign))
  ) {
    return Response.json({ error: "Bộ lọc không hợp lệ" }, { status: 400 });
  }
  // Only simulated data is public. Require SV1 admin authorization before adding SQL.
  const report = getReport(
    custom ? range : monthPeriod(month),
    collection,
    campaign,
  );
  if (!report)
    return Response.json(
      { error: "Chưa hỗ trợ nguồn dữ liệu này" },
      { status: 503 },
    );
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
