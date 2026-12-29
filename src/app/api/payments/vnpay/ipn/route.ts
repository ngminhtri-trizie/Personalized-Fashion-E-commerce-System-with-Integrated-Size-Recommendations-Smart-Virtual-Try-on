import { recordVnpayIpn } from "@/lib/vnpay-payment";

export async function GET(request: Request) {
  try {
    return Response.json(await recordVnpayIpn(new URL(request.url).searchParams));
  } catch (error) {
    console.error("VNPAY Sandbox IPN thất bại", error);
    return Response.json({ RspCode: "99", Message: "Unknown error" });
  }
}
