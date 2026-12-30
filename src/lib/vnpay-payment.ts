import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import type { PoolClient } from "pg";
import { VNPay, type ReturnQueryFromVNPay } from "vnpay";
import { db } from "@/lib/db";

class PaymentError extends Error {}

function gateway() {
  const { VNPAY_TMN_CODE: tmnCode, VNPAY_HASH_SECRET: secureSecret } = process.env;
  if (!tmnCode || !secureSecret) throw new PaymentError("Chưa cấu hình VNPAY Sandbox.");
  return new VNPay({ tmnCode, secureSecret, testMode: true, enableLog: false });
}

export function paymentErrorMessage(error: unknown) {
  return error instanceof PaymentError ? error.message : null;
}

function vietnamTime(date: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));

  return Number(`${values.year}${values.month}${values.day}${values.hour}${values.minute}${values.second}`);
}

async function inTransaction<T>(callback: (client: PoolClient) => Promise<T>) {
  const client = await db.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

type StockLine = { variant_id: number; quantity: number };

async function orderLines(client: PoolClient, orderId: number) {
  const { rows } = await client.query<StockLine>(
    "SELECT variant_id, quantity FROM public.order_items WHERE order_id=$1 ORDER BY variant_id",
    [orderId],
  );
  if (!rows.length) throw new Error("Đơn không có sản phẩm.");
  return rows;
}

export async function startVnpayPayment(orderId: number, userId: string, ip: string) {
  const vnpay = gateway();
  const baseUrl = process.env.APP_URL;
  if (!baseUrl) throw new PaymentError("Thiếu APP_URL cho trang thanh toán.");
  const returnUrl = new URL("/payment/result", baseUrl);

  return inTransaction(async (client) => {
    const { rows: [order] } = await client.query<{ total_vnd: string; status: string }>(
      "SELECT total_vnd,status FROM public.orders WHERE id=$1 AND user_id=$2 FOR UPDATE",
      [orderId, userId],
    );
    if (!order || order.status !== "pending_payment") {
      throw new PaymentError("Đơn không còn ở trạng thái chờ thanh toán.");
    }

    const { rows: [existing] } = await client.query<{
      status: string; checkout_url: string; active: boolean;
    }>(
      "SELECT status,checkout_url,expires_at > now() AS active FROM public.payments WHERE order_id=$1",
      [orderId],
    );
    if (existing) {
      if (existing.status === "pending" && existing.active) return existing.checkout_url;
      throw new PaymentError("Phiên Sandbox đã hết hạn hoặc cần được đối soát.");
    }

    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60_000);
    const amount = Number(order.total_vnd);
    const ref = randomUUID().replaceAll("-", "");
    const url = vnpay.buildPaymentUrl({
      vnp_Amount: amount,
      vnp_TxnRef: ref,
      vnp_OrderInfo: `Fashion Fit FF-${orderId}`,
      vnp_ReturnUrl: returnUrl.toString(),
      vnp_IpAddr: isIP(ip) ? ip : "127.0.0.1",
      vnp_CreateDate: vietnamTime(now),
      vnp_ExpireDate: vietnamTime(expires),
    });

    for (const line of await orderLines(client, orderId)) {
      const result = await client.query(
        `UPDATE public.product_variants SET reserved_qty=reserved_qty+$2
         WHERE id=$1 AND stock_on_hand-reserved_qty >= $2`,
        [line.variant_id, line.quantity],
      );
      if (result.rowCount !== 1) throw new PaymentError("Sản phẩm không còn đủ tồn để thanh toán.");
    }

    await client.query(
      `INSERT INTO public.payments (order_id,provider_ref,amount_vnd,checkout_url,expires_at)
       VALUES ($1,$2,$3,$4,$5)`,
      [orderId, ref, amount, url, expires],
    );

    return url;
  });
}

export function verifiedVnpayQuery(params: URLSearchParams, fromIpn: boolean) {
  const pairs = [...params.entries()];

  if (new Set(params.keys()).size !== pairs.length ||
      params.get("vnp_TmnCode") !== process.env.VNPAY_TMN_CODE ||
      !/^[0-9a-f]{32}$/.test(params.get("vnp_TxnRef") ?? "") ||
      !/^\d+$/.test(params.get("vnp_Amount") ?? "") ||
      !params.get("vnp_SecureHash")) return null;

  const query = Object.fromEntries(pairs) as ReturnQueryFromVNPay;
  const vnpay = gateway();
  const verified = fromIpn ? vnpay.verifyIpnCall(query) : vnpay.verifyReturnUrl(query);
  return verified.isVerified ? verified : null;
}

export async function recordVnpayIpn(params: URLSearchParams) {
  const verified = verifiedVnpayQuery(params, true);
  if (!verified) return { RspCode: "97", Message: "Invalid checksum" };

  return inTransaction(async (client) => {
    const { rows: [payment] } = await client.query<{
      order_id: number; amount_vnd: string; status: string;
    }>(
      `SELECT order_id, amount_vnd, status FROM public.payments
       WHERE provider_ref=$1 FOR UPDATE`,
      [verified.vnp_TxnRef],
    );
    if (!payment) return { RspCode: "01", Message: "Order not found" };
    if (Number(payment.amount_vnd) !== verified.vnp_Amount) {
      return { RspCode: "04", Message: "Invalid amount" };
    }
    if (payment.status !== "pending") {
      return { RspCode: "02", Message: "Order already confirmed" };
    }

    const response = String(verified.vnp_ResponseCode);
    const status = String(verified.vnp_TransactionStatus ?? "");
    if (!/^\d{1,2}$/.test(response) || !/^\d{1,2}$/.test(status)) {
      return { RspCode: "99", Message: "Invalid status" };
    }
    const paid = verified.isSuccess && Number(status) === 0;
    const transaction = String(verified.vnp_TransactionNo ?? "");
    if (paid && (!/^\d{1,20}$/.test(transaction) || /^0+$/.test(transaction))) {
      return { RspCode: "99", Message: "Invalid transaction" };
    }

    const update = await client.query(
      "UPDATE public.orders SET status=$2 WHERE id=$1 AND status='pending_payment'",
      [payment.order_id, paid ? "paid" : "payment_failed"],
    );
    if (update.rowCount !== 1) throw new Error("Trạng thái đơn không khớp giao dịch.");

    for (const line of await orderLines(client, payment.order_id)) {
      const updated = await client.query(
        `UPDATE public.product_variants
         SET reserved_qty=reserved_qty-$2, stock_on_hand=stock_on_hand-$3
         WHERE id=$1 AND reserved_qty >= $2`,
        [line.variant_id, line.quantity, paid ? line.quantity : 0],
      );
      if (updated.rowCount !== 1) throw new Error("Tồn đã giữ không khớp đơn hàng.");
    }

    await client.query(
      `UPDATE public.payments SET status=$2, provider_transaction=$3, updated_at=now()
       WHERE provider_ref=$1`,
      [verified.vnp_TxnRef, paid ? "paid" : "failed", paid ? transaction : null],
    );

    return { RspCode: "00", Message: "Confirm success" };
  });
}
