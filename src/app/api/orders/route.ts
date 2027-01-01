import { auth } from "@/lib/auth";
import { createOrder, readOrderInput } from "@/lib/orders";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) {
    return Response.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
  }

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return Response.json({ error: "Yêu cầu cần ở định dạng JSON." }, { status: 415 });
  }

  const input = readOrderInput(await request.json().catch(() => null));
  if (!input) {
    return Response.json({ error: "Kiểm tra giỏ và các trường thông tin của đơn." }, { status: 400 });
  }

  try {
    const result = await createOrder(input, session.user.id);
    if (result.kind === "cart-changed") {
      return Response.json({ error: "Giỏ hàng, giá hoặc tồn kho đã thay đổi. Vui lòng kiểm tra lại giỏ." }, { status: 409 });
    }

    return Response.json(
      { orderId: result.order.id, orderCode: `FF-${result.order.id}`, totalVnd: Number(result.order.totalVnd) },
      { status: result.kind === "created" ? 201 : 200 },
    );
  } catch (error) {
    console.error("Không tạo được đơn Fashion Fit", error instanceof Error ? error.name : "Unknown");
    return Response.json({ error: "Chưa tạo được đơn. Vui lòng thử lại." }, { status: 500 });
  }
}
