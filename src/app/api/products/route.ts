import { db } from "@/lib/db";

export async function GET() {
  const { rows } = await db.query(`
    SELECT id, slug, name, price_vnd AS "priceVnd"
    FROM products
    WHERE is_active = true
    ORDER BY id
  `);

  return Response.json({ products: rows });
}