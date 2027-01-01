import { validateSelections } from "@/features/cart/cart-types";
import type { CartSelection } from "@/features/cart/cart-types";
import { readCartQuote } from "@/lib/cart-quote";
import { db } from "@/lib/db";
import { lockCart, readCart } from "@/lib/cart";

type OrderInput = {
  requestId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  expectedTotalVnd: number;
  items: CartSelection[];
};

export function readOrderInput(body: unknown): OrderInput | null {
  if (!body || typeof body !== "object") return null;
  const input = body as Partial<OrderInput>;
  const items = validateSelections(input.items);

  if (
    !items?.length ||
    typeof input.requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestId) ||
    typeof input.expectedTotalVnd !== "number" ||
    !Number.isSafeInteger(input.expectedTotalVnd) || input.expectedTotalVnd < 1 ||
    typeof input.customerName !== "string" ||
    typeof input.customerEmail !== "string" ||
    typeof input.shippingAddress !== "string"
  ) return null;

  const customerName = input.customerName.trim();
  const customerEmail = input.customerEmail.trim();
  const shippingAddress = input.shippingAddress.trim();

  if (
    customerName.length < 2 || customerName.length > 100 ||
    customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
    shippingAddress.length < 5 || shippingAddress.length > 350
  ) return null;

  return {
    requestId: input.requestId,
    customerName,
    customerEmail,
    shippingAddress,
    expectedTotalVnd: input.expectedTotalVnd,
    items,
  };
}

type OrderResult = { id: number; totalVnd: string };
type OrderOutcome =
  | { kind: "created" | "already-created"; order: OrderResult }
  | { kind: "cart-changed" };

export async function createOrder(input: OrderInput, userId: string): Promise<OrderOutcome> {
  const client = await db.connect();

  try {
    await client.query("BEGIN");
    await lockCart(client, userId);

    const { rows: [order] } = await client.query<OrderResult>(`
      INSERT INTO public.orders (request_id, customer_name, customer_email, shipping_address, total_vnd, user_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (request_id) DO NOTHING
      RETURNING id, total_vnd AS "totalVnd"
    `, [input.requestId, input.customerName, input.customerEmail, input.shippingAddress,
         input.expectedTotalVnd, userId]);

    if (!order) {
      const { rows: [previous] } = await client.query<OrderResult>(`
        SELECT id, total_vnd AS "totalVnd"
        FROM public.orders WHERE request_id = $1 AND user_id = $2
      `, [input.requestId, userId]);
      if (!previous) {
        await client.query("ROLLBACK");
        return { kind: "cart-changed" };
      }
      await client.query("COMMIT");
      return { kind: "already-created", order: previous };
    }

    const stored = await readCart(userId, client);
    if (stored.length !== input.items.length ||
        !stored.every(item => input.items.some(line => line.variantId === item.variantId && line.quantity === item.quantity))) {
      await client.query("ROLLBACK");
      return { kind: "cart-changed" };
    }

    const quote = await readCartQuote(input.items, client);
    if (quote.missingIds.length || quote.totalVnd !== input.expectedTotalVnd ||
        quote.lines.some((line) => line.availableStock < line.quantity)) {
      await client.query("ROLLBACK");
      return { kind: "cart-changed" };
    }

    for (const line of quote.lines) {
      await client.query(`
        INSERT INTO public.order_items (order_id, variant_id, product_name, color, size, unit_price_vnd, quantity)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [order.id, line.variantId, line.name, line.color, line.size, line.priceVnd, line.quantity]);
    }

    await client.query("DELETE FROM public.cart_items WHERE user_id=$1", [userId]);
    await client.query("COMMIT");
    return { kind: "created", order };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
