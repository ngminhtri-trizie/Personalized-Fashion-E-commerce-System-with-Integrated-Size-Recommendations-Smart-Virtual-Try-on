import { validateSelections } from "@/features/cart/cart-types";
import { readCartQuote } from "@/lib/cart-quote";

export async function POST(request: Request) {
  const items = validateSelections(await request.json().catch(() => null));
  if (!items) return Response.json({ error: "Giỏ hàng không hợp lệ." }, { status: 400 });
  return Response.json(await readCartQuote(items));
}
