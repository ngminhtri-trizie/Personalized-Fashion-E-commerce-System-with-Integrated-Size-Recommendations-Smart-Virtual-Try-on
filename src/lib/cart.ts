import type { PoolClient } from "pg";
import { db } from "@/lib/db";
import { maxCartLines, maxItemQuantity, type CartSelection } from "@/features/cart/cart-types";

export class CartError extends Error {}

export async function lockCart(client: PoolClient, userId: string) {
  await client.query("SELECT pg_advisory_xact_lock(190271, hashtext($1))", [userId]);
}

export async function readCart(userId: string, client?: PoolClient) {
  const { rows } = await (client ?? db).query<CartSelection>(
    'SELECT variant_id AS "variantId", quantity FROM public.cart_items WHERE user_id=$1 ORDER BY variant_id',
    [userId],
  );
  return rows;
}

export async function mutateCart(
  userId: string, action: "add" | "set" | "remove", variantId: number, quantity = 1,
) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await lockCart(client, userId);
    const items = await readCart(userId, client);
    const existing = items.find(item => item.variantId === variantId);

    if (action === "remove") {
      await client.query("DELETE FROM public.cart_items WHERE user_id=$1 AND variant_id=$2", [userId, variantId]);
    } else {
      const next = action === "add" ? (existing?.quantity ?? 0) + quantity : quantity;
      if (next < 1 || next > maxItemQuantity) throw new CartError("Mỗi biến thể tối đa 10 sản phẩm.");
      if (!existing && items.length >= maxCartLines) throw new CartError("Giỏ hàng tối đa 20 biến thể.");

      const { rows: [variant] } = await client.query<{ available: number }>(
        "SELECT v.stock_on_hand-v.reserved_qty AS available FROM public.product_variants v JOIN public.products p ON p.id=v.product_id WHERE v.id=$1 AND p.is_active=true",
        [variantId],
      );
      if (!variant || next > variant.available) throw new CartError("Sản phẩm không còn đủ tồn kho.");

      await client.query(
        `INSERT INTO public.cart_items (user_id,variant_id,quantity)
         VALUES ($1,$2,$3)
         ON CONFLICT (user_id,variant_id) DO UPDATE SET quantity=EXCLUDED.quantity,updated_at=now()`,
        [userId, variantId, next],
      );
    }

    const result = await readCart(userId, client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
