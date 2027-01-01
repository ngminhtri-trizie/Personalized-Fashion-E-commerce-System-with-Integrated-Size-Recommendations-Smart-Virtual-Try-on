import { auth } from "@/lib/auth";
import { CartError, mutateCart, readCart } from "@/lib/cart";
import { validateSelections } from "@/features/cart/cart-types";

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: Request) {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return json({ error: "Vui lòng đăng nhập." }, 401);
    return json({ items: await readCart(session.user.id) });
  } catch (error) {
    console.error("Cart GET", error instanceof Error ? error.name : "Unknown");
    return json({ error: "Không tải được giỏ hàng." }, 500);
  }
}

async function change(request: Request, action: "add" | "set" | "remove") {
  try {
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) return json({ error: "Vui lòng đăng nhập." }, 401);

    const origin = request.headers.get("origin");
    const allowed = [process.env.APP_URL, process.env.BETTER_AUTH_URL]
      .filter((url): url is string => Boolean(url))
      .map(url => new URL(url).origin);
    if (!origin || !allowed.includes(origin)) return json({ error: "Nguồn yêu cầu không hợp lệ." }, 403);

    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
      return json({ error: "Yêu cầu cần ở định dạng JSON." }, 415);

    const body = await request.json().catch(() => null);
    const selection = validateSelections([{ variantId: body?.variantId, quantity: action === "set" ? body?.quantity : 1 }]);
    if (!selection?.length) return json({ error: "Sản phẩm hoặc số lượng không hợp lệ." }, 400);

    const { variantId, quantity } = selection[0];
    return json({ items: await mutateCart(session.user.id, action, variantId, quantity) });
  } catch (error) {
    if (error instanceof CartError) return json({ error: error.message }, 409);
    console.error("Cart mutation", error instanceof Error ? error.name : "Unknown");
    return json({ error: "Không lưu được giỏ hàng." }, 500);
  }
}

export async function POST(request: Request) { return change(request, "add"); }
export async function PATCH(request: Request) { return change(request, "set"); }
export async function DELETE(request: Request) { return change(request, "remove"); }
