import { auth } from "@/lib/auth";
import { paymentErrorMessage, startVnpayPayment } from "@/lib/vnpay-payment";

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: "Vui lòng đăng nhập." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const id = body?.orderId;

  if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
    return Response.json({ error: "Đơn hàng không hợp lệ." }, { status: 400 });
  }

  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    return Response.json({ url: await startVnpayPayment(id, session.user.id, ip) });
  } catch (error) {
    const message = paymentErrorMessage(error);
    if (!message) console.error("Không mở được Sandbox", error);
    return Response.json(
      { error: message ?? "Chưa mở được trang Sandbox." },
      { status: message ? 409 : 500 },
    );
  }
}
