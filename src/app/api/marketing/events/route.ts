import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const allowedEvents = new Set([
  "page_view",
  "lookbook_product_click",
  "product_view",
  "size_recommendation_used",
  "try_on_completed",
  "add_to_cart",
  "begin_checkout",
]);

const productEvents = new Set([
  "lookbook_product_click",
  "product_view",
  "size_recommendation_used",
  "try_on_completed",
  "add_to_cart",
]);

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function readId(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null;

  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= 2147483647
  ) {
    return value;
  }

  return undefined;
}

function readUtm(value: unknown): string | null {
  return typeof value === "string"
    ? value.trim().slice(0, 120) || null
    : null;
}

function badRequest(error: string) {
  return Response.json({ error }, { status: 400 });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");

  if (
    origin &&
    origin !== new URL(request.url).origin &&
    origin !== process.env.APP_URL
  ) {
    return Response.json(
      { error: "Nguồn yêu cầu không hợp lệ." },
      { status: 403 },
    );
  }

  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  ) {
    return Response.json(
      { error: "Yêu cầu cần ở định dạng JSON." },
      { status: 415 },
    );
  }

  if (process.env.ANALYTICS_PREVIEW === "1") {
    return Response.json({ ok: true, skipped: true });
  }

  const raw = await request.text().catch(() => "");

  if (raw.length > 8192) {
    return Response.json(
      { error: "Dữ liệu quá lớn." },
      { status: 413 },
    );
  }

  let value: unknown;

  try {
    value = JSON.parse(raw);
  } catch {
    return badRequest("JSON không hợp lệ.");
  }

  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return badRequest("Dữ liệu không hợp lệ.");
  }

  const data = value as Record<string, unknown>;

  const visitId = data.visit_id;
  const eventKey = data.event_key;
  const eventName = data.event_name;
  const pagePath = data.page_path;

  if (!isUuid(visitId) || !isUuid(eventKey)) {
    return badRequest("Mã phiên hoặc mã sự kiện không hợp lệ.");
  }

  if (
    typeof eventName !== "string" ||
    !allowedEvents.has(eventName)
  ) {
    return badRequest("Sự kiện không được hỗ trợ.");
  }

  if (
    typeof pagePath !== "string" ||
    pagePath.length > 300 ||
    !/^\/(?:lookbook|products(?:\/[a-z0-9-]+)?|cart|login|payment\/result)?$/.test(pagePath)
  ) {
    return badRequest("Đường dẫn không hợp lệ.");
  }

  let productId = readId(data.product_id);
  const variantId = readId(data.variant_id);
  const productSlug = data.product_slug ?? null;

  if (productId === undefined || variantId === undefined) {
    return badRequest("Mã sản phẩm hoặc biến thể không hợp lệ.");
  }

  if (
    productSlug !== null &&
    (
      typeof productSlug !== "string" ||
      productSlug.length > 70 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(productSlug)
    )
  ) {
    return badRequest("Slug sản phẩm không hợp lệ.");
  }

  if (
    productEvents.has(eventName) &&
    productId === null &&
    variantId === null &&
    productSlug === null
  ) {
    return badRequest("Thiếu thông tin sản phẩm.");
  }

  if (eventName === "add_to_cart" && variantId === null) {
    return badRequest("Thiếu biến thể sản phẩm.");
  }

  try {
    const session = await auth.api.getSession({
      headers: request.headers,
      query: {
        disableRefresh: true,
        disableCookieCache: true,
      },
    });

    const userId = session?.user.id ?? null;

    if (
      productId !== null ||
      variantId !== null ||
      productSlug !== null
    ) {
      const product = await db.query<{ id: number }>(
        `
        SELECT p.id
        FROM public.products AS p
        LEFT JOIN public.product_variants AS v
          ON v.product_id = p.id
          AND v.id = $3
        WHERE p.is_active = true
          AND ($1::integer IS NULL OR p.id = $1)
          AND ($2::text IS NULL OR p.slug = $2)
          AND ($3::integer IS NULL OR v.id IS NOT NULL)
        LIMIT 1
        `,
        [productId, productSlug, variantId],
      );

      if (!product.rows[0]) {
        return badRequest("Không tìm thấy sản phẩm phù hợp.");
      }

      productId = product.rows[0].id;
    }

    const result = await db.query<{
      visit_saved: boolean;
      event_saved: boolean;
    }>(
      `
      WITH saved_visit AS (
        INSERT INTO public.visits AS existing_visit (
          visit_id,
          user_id,
          utm_source,
          utm_medium,
          utm_campaign
        )
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (visit_id) DO UPDATE
        SET user_id = COALESCE(
          existing_visit.user_id,
          EXCLUDED.user_id
        )
        WHERE existing_visit.user_id IS NULL
          OR EXCLUDED.user_id IS NULL
          OR existing_visit.user_id = EXCLUDED.user_id
        RETURNING visit_id
      ),
      saved_event AS (
        INSERT INTO public.events (
          event_key,
          visit_id,
          event_name,
          product_id,
          variant_id,
          page_path
        )
        SELECT
          $6,
          visit_id,
          $7,
          $8,
          $9,
          $10
        FROM saved_visit
        ON CONFLICT (event_key) DO NOTHING
        RETURNING event_id
      )
      SELECT
        EXISTS (SELECT 1 FROM saved_visit) AS visit_saved,
        EXISTS (SELECT 1 FROM saved_event) AS event_saved
      `,
      [
        visitId,
        userId,
        readUtm(data.utm_source),
        readUtm(data.utm_medium),
        readUtm(data.utm_campaign),
        eventKey,
        eventName,
        productId,
        variantId,
        pagePath,
      ],
    );

    if (!result.rows[0]?.visit_saved) {
      return Response.json(
        { error: "Phiên truy cập thuộc tài khoản khác." },
        { status: 409 },
      );
    }

    return Response.json({
      ok: true,
      duplicate: !result.rows[0].event_saved,
    });
  } catch (error) {
    console.error(
      "Lỗi ghi nhận sự kiện Marketing:",
      error instanceof Error ? error.name : "Unknown",
    );

    return Response.json(
      { error: "Không thể ghi nhận sự kiện." },
      { status: 500 },
    );
  }
}