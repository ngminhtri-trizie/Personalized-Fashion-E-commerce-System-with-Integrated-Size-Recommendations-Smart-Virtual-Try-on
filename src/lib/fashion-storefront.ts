import { db } from "@/lib/db";

type FashionProduct = {
  id: number;
  slug: string;
  name: string;
  description: string;
  collection: string;
  priceVnd: number;
};

type FashionVariant = {
  id: number;
  color: string;
  size: string;
  availableStock: number;
};

type SizeRange = { size: string; minCm: number; maxCm: number };

const priceFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

export function formatFashionPrice(value: number) {
  return priceFormatter.format(value);
}

export function fashionPhoto(slug: string) {
  const photos: Record<string, string> = {
    "ao-so-mi-linen": "/fashion-fit/ao-so-mi-linen.webp",
    "ao-thun-cotton": "/fashion-fit/ao-thun-cotton.webp",
  };

  return photos[slug] ?? null;
}

export async function readFashionProduct(slug: string) {
  const { rows: [product] } = await db.query<FashionProduct>(`
    SELECT id, slug, name, description, collection, price_vnd AS "priceVnd"
    FROM public.products WHERE slug = $1 AND is_active = true
  `, [slug]);

  if (!product) return null;

  const [variants, sizes] = await Promise.all([
    db.query<FashionVariant>(`
      SELECT id, color, size, stock_on_hand - reserved_qty AS "availableStock"
      FROM public.product_variants WHERE product_id = $1 ORDER BY id
    `, [product.id]),
    db.query<SizeRange>(`
      SELECT size, chest_min_cm::float8 AS "minCm", chest_max_cm::float8 AS "maxCm"
      FROM public.size_charts WHERE product_id = $1 ORDER BY chest_min_cm
    `, [product.id]),
  ]);

  return { ...product, variants: variants.rows, sizes: sizes.rows };
}
