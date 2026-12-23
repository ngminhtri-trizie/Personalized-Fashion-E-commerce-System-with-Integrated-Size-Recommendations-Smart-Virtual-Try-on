import { db } from "@/lib/db";

type CatalogProduct = {
  id: number;
  slug: string;
  name: string;
  priceVnd: number;
};

export async function listProducts() {
  const { rows } = await db.query<CatalogProduct>(`
    SELECT id, slug, name, price_vnd AS "priceVnd"
    FROM public.products
    WHERE is_active = true
    ORDER BY id
  `);

  return rows;
}