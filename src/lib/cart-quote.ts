import type { PoolClient } from "pg";
import { db } from "@/lib/db";
import type { CartLine, CartQuote, CartSelection } from "@/features/cart/cart-types";

export async function readCartQuote(items: CartSelection[], connection: Pick<PoolClient, "query"> = db): Promise<CartQuote> {
  if (!items.length) return { lines: [], missingIds: [], totalVnd: 0 };

  const { rows } = await connection.query<Omit<CartLine, "quantity">>(`
    SELECT v.id AS "variantId", p.name, p.slug, v.color, v.size,
           p.price_vnd AS "priceVnd", v.stock_on_hand - v.reserved_qty AS "availableStock"
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    WHERE v.id = ANY($1::integer[]) AND p.is_active = true
  `, [items.map((item) => item.variantId)]);

  const byId = new Map(rows.map((row) => [row.variantId, row]));
  const lines: CartLine[] = [];
  const missingIds: number[] = [];

  for (const item of items) {
    const row = byId.get(item.variantId);
    if (!row) missingIds.push(item.variantId);
    else lines.push({ ...row, quantity: item.quantity });
  }

  return { lines, missingIds, totalVnd: lines.reduce((sum, line) =>
    sum + line.priceVnd * line.quantity, 0) };
}
