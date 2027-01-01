import { db } from "@/lib/db";
import { fashionPhoto } from "@/lib/fashion-storefront";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  try {
    const { rows } = await db.query<{ image_data: Buffer | null }>(
      `SELECT pi.image_data
       FROM public.products AS p
       LEFT JOIN public.product_images AS pi
         ON pi.product_id = p.id
       WHERE p.slug = $1
         AND p.is_active = true
       LIMIT 1`,
      [slug],
    );

    if (rows.length === 0) {
      return new Response(null, { status: 404 });
    }

    if (rows[0].image_data) {
      return new Response(new Uint8Array(rows[0].image_data), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    // Giữ lại những ảnh sản phẩm cũ trong thư mục public.
    const oldPhoto = fashionPhoto(slug);

    if (oldPhoto) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: oldPhoto,
          "Cache-Control": "no-store",
        },
      });
    }

    return new Response(null, { status: 404 });
  } catch (error) {
    console.error("Không tải được hình ảnh sản phẩm", error);

    return new Response(null, { status: 500 });
  }
}