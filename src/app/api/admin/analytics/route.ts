import { analyticsAccess } from "@/lib/analytics/access";
import { todayInVietnam, validPeriod } from "@/lib/analytics/period";
import { getReport } from "@/lib/analytics/repository";

export async function GET(request: Request) {
  const access = await analyticsAccess(request.headers);
  if (access !== 200)
    return Response.json(
      {
        error:
          access === 503
            ? "Không thể kết nối nguồn dữ liệu"
            : "Cần quyền quản trị",
      },
      { status: access },
    );
  const params = new URL(request.url).searchParams;
  const period = { from: params.get("from") ?? "", to: params.get("to") ?? "" };
  if (
    !validPeriod(period, { from: "2000-01-01", to: todayInVietnam() }) ||
    (params.get("campaign")?.length ?? 0) > 2048 ||
    params.get("month")
  ) {
    return Response.json({ error: "Bộ lọc không hợp lệ" }, { status: 400 });
  }
  try {
    const report = await getReport(
      period,
      params.get("collection") ?? "",
      params.get("campaign") ?? "",
    );
    return Response.json(report, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return Response.json(
      { error: "Không tải được dữ liệu từ cửa hàng" },
      { status: 503 },
    );
  }
}
