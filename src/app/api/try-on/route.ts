import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { getTryOnGarment } from "@/lib/try-on-garments";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const MAX_REQUEST_SIZE = MAX_IMAGE_SIZE + 64 * 1024;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const JOB_STATUSES = new Set([
  "queued",
  "running",
  "completed",
  "failed",
]);

type VariantRow = {
  id: number;
  slug: string;
  color: string;
};

function json(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function error(message: string, status: number) {
  return json({ error: message }, status);
}

function validJobId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

async function getUserId(request: Request) {
  const session = await auth.api.getSession({
    headers: request.headers,
    query: {
      disableRefresh: true,
      disableCookieCache: true,
    },
  });

  return session?.user.id ?? null;
}

async function requestAI(
  path: string,
  userId: string,
  options: RequestInit = {},
) {
  const apiUrl = process.env.TRYON_API_URL;
  const apiToken = process.env.TRYON_API_TOKEN;

  if (!apiUrl || !apiToken) {
    throw new Error("Thiếu cấu hình Python AI API");
  }

  const baseUrl = new URL(apiUrl);

  if (
    baseUrl.protocol !== "http:" ||
    baseUrl.hostname !== "127.0.0.1"
  ) {
    throw new Error("Python AI API phải chạy cục bộ");
  }

  return fetch(`${baseUrl.origin}${path}`, {
    ...options,
    headers: {
      "X-TryOn-Token": apiToken,
      "X-TryOn-Owner": userId,
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
}

function handleAIError(response: Response, creatingJob = false) {
  switch (response.status) {
    case 409:
      return error(
        creatingJob
          ? "AI đang xử lý một yêu cầu khác. Vui lòng thử lại sau."
          : "Ảnh thử đồ chưa sẵn sàng.",
        409,
      );

    case 404:
      return error("Yêu cầu thử đồ không tồn tại hoặc đã hết hạn.", 404);

    case 413:
      return error("Ảnh vượt quá kích thước cho phép.", 413);

    case 400:
    case 415:
    case 422:
      return error("Ảnh hoặc dữ liệu thử đồ không hợp lệ.", 400);

    case 429:
      return error("AI đang quá tải. Vui lòng thử lại sau.", 429);

    default:
      return error("Dịch vụ thử đồ AI hiện không khả dụng.", 503);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");

  if (
    origin &&
    origin !== new URL(request.url).origin &&
    origin !== process.env.APP_URL
  ) {
    return error("Nguồn yêu cầu không hợp lệ.", 403);
  }

  try {
    const userId = await getUserId(request);

    if (!userId) {
      return error("Vui lòng đăng nhập để sử dụng thử đồ AI.", 401);
    }

    const contentType = request.headers.get("content-type");

    if (!contentType?.toLowerCase().startsWith("multipart/form-data")) {
      return error("Yêu cầu phải chứa dữ liệu ảnh.", 415);
    }

    const lengthHeader = request.headers.get("content-length");

    if (!lengthHeader) {
      return error("Không xác định được kích thước yêu cầu.", 411);
    }

    const contentLength = Number(lengthHeader);

    if (
      !Number.isSafeInteger(contentLength) ||
      contentLength <= 0
    ) {
      return error("Kích thước yêu cầu không hợp lệ.", 400);
    }

    if (contentLength > MAX_REQUEST_SIZE) {
      return error("Ảnh tải lên không được vượt quá 8 MB.", 413);
    }

    let form: FormData;

    try {
      form = await request.formData();
    } catch {
      return error("Không thể đọc ảnh tải lên.", 400);
    }

    const person = form.get("person");
    const variantValue = form.get("variantId");

    if (!person || typeof person === "string") {
      return error("Vui lòng tải ảnh của bạn lên.", 400);
    }

    if (person.size === 0 || person.size > MAX_IMAGE_SIZE) {
      return error("Kích thước ảnh không hợp lệ. Tối đa 8 MB.", 400);
    }

    if (!ALLOWED_IMAGE_TYPES.has(person.type)) {
      return error("Chỉ hỗ trợ ảnh JPG, PNG và WEBP.", 415);
    }

    if (
      typeof variantValue !== "string" ||
      !/^\d+$/.test(variantValue)
    ) {
      return error("Vui lòng chọn sản phẩm và biến thể.", 400);
    }

    const variantId = Number(variantValue);

    if (
      !Number.isSafeInteger(variantId) ||
      variantId <= 0 ||
      variantId > 2147483647
    ) {
      return error("Biến thể sản phẩm không hợp lệ.", 400);
    }

    const {
      rows: [variant],
    } = await db.query<VariantRow>(
      `
        SELECT v.id, p.slug, v.color
        FROM public.product_variants AS v
        JOIN public.products AS p ON p.id = v.product_id
        WHERE v.id = $1
          AND p.is_active = TRUE
      `,
      [variantId],
    );

    if (!variant) {
      return error("Không tìm thấy biến thể sản phẩm.", 404);
    }

    const garment = getTryOnGarment(
      variant.slug,
      variant.color,
    );

    if (!garment) {
      return error(
        "Phiên bản màu này chưa hỗ trợ thử đồ AI.",
        422,
      );
    }

    const garmentPath = join(
      process.cwd(),
      "public",
      garment.imagePath.slice(1),
    );

    const garmentBuffer = await readFile(garmentPath);

    const garmentBlob = new Blob(
      [new Uint8Array(garmentBuffer)],
      { type: "image/webp" },
    );

    const aiForm = new FormData();

    aiForm.append("person", person, "person-image");
    aiForm.append("garment", garmentBlob, "garment.webp");
    aiForm.append("category", garment.category);
    aiForm.append(
      "garment_photo_type",
      garment.garmentPhotoType,
    );
    aiForm.append("segmentation_free", "false");

    const response = await requestAI("/jobs", userId, {
      method: "POST",
      body: aiForm,
    });

    if (!response.ok) {
      return handleAIError(response, true);
    }

    const result = await response.json();

    if (!validJobId(result?.job_id)) {
      return error("Phản hồi từ AI không hợp lệ.", 502);
    }

    return json(
      {
        job_id: result.job_id,
        status: "queued",
      },
      202,
    );
  } catch (err) {
    console.error("[TryOn POST]", err);

    return error(
      "Không thể kết nối dịch vụ thử đồ AI. Vui lòng thử lại.",
      503,
    );
  }
}

export async function GET(request: Request) {
  try {
    const userId = await getUserId(request);

    if (!userId) {
      return error("Vui lòng đăng nhập.", 401);
    }

    const url = new URL(request.url);
    const jobId = url.searchParams.get("jobId");
    const getImage = url.searchParams.get("image") === "1";

    if (!validJobId(jobId)) {
      return error("Mã yêu cầu không hợp lệ.", 400);
    }

    const path = getImage
      ? `/jobs/${jobId}/image`
      : `/jobs/${jobId}`;

    const response = await requestAI(path, userId, {
      method: "GET",
    });

    if (!response.ok) {
      return handleAIError(response);
    }

    if (getImage) {
      if (
        !response.headers
          .get("content-type")
          ?.startsWith("image/png")
      ) {
        return error("Định dạng ảnh kết quả không hợp lệ.", 502);
      }

      const image = await response.arrayBuffer();

      return new Response(image, {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const result = await response.json();

    if (!JOB_STATUSES.has(result?.status)) {
      return error("Trạng thái xử lý từ AI không hợp lệ.", 502);
    }

    return json({
      job_id: jobId,
      status: result.status,
      error:
        result.status === "failed"
          ? "AI không thể tạo ảnh. Vui lòng thử lại."
          : null,
    });
  } catch (err) {
    console.error("[TryOn GET]", err);

    return error("Không thể kết nối dịch vụ thử đồ AI.", 503);
  }
}