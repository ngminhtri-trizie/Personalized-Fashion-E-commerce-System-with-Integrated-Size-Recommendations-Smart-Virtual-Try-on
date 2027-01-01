import {
  randomUUID,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import type { PoolClient } from "pg";
import { VNPay, type ReturnQueryFromVNPay } from "vnpay";
import { db } from "@/lib/db";

class PaymentError extends Error {}

function gateway() {
  const tmnCode = process.env.VNPAY_TMN_CODE;
  const secureSecret = process.env.VNPAY_HASH_SECRET;
  const vnpayHost =
    process.env.VNPAY_HOST || "https://sandbox.vnpayment.vn";

  if (!tmnCode || !secureSecret) {
    throw new PaymentError("Chưa cấu hình VNPAY Sandbox.");
  }

  if (
    ![
      "https://sandbox.vnpayment.vn",
      "https://sandbox.vnpaytest.vn",
    ].includes(vnpayHost)
  ) {
    throw new PaymentError("Địa chỉ VNPAY Sandbox không hợp lệ.");
  }

  return new VNPay({
    tmnCode,
    secureSecret,
    vnpayHost,
    testMode: false,
    enableLog: false,
  });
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

export function verifiedVnpayQuery(
  params: URLSearchParams,
  fromIpn: boolean,
) {
  const pairs = [...params.entries()];

  if (
    new Set(params.keys()).size !== pairs.length ||
    params.get("vnp_TmnCode") !==
      process.env.VNPAY_TMN_CODE ||
    !/^[0-9a-f]{32}$/.test(
      params.get("vnp_TxnRef") ?? "",
    ) ||
    !/^\d+$/.test(
      params.get("vnp_Amount") ?? "",
    ) ||
    !params.get("vnp_SecureHash")
  ) {
    return null;
  }

  const query = Object.fromEntries(
    pairs,
  ) as ReturnQueryFromVNPay;

  const vnpay = gateway();

  const verified = fromIpn
    ? vnpay.verifyIpnCall(query)
    : vnpay.verifyReturnUrl(query);

  return verified.isVerified
    ? verified
    : null;
}

// VNPAY gửi số tiền theo đơn vị VND nhân 100.
function parseVnpayAmount(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;

  const amount = Number(raw);

  if (
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    amount % 100 !== 0
  ) {
    return null;
  }

  return amount / 100;
}

type VerifiedPayment = {
  ref: string;
  amountVnd: number;
  paid: boolean;
  transaction: string;
};

async function applyVerifiedPayment(data: VerifiedPayment) {
  if (
    !Number.isSafeInteger(data.amountVnd) ||
    data.amountVnd <= 0
  ) {
    return {
      RspCode: "04",
      Message: "Invalid amount",
    };
  }

  if (
    data.paid &&
    (!/^\d{1,20}$/.test(data.transaction) ||
      /^0+$/.test(data.transaction))
  ) {
    return {
      RspCode: "99",
      Message: "Invalid transaction",
    };
  }

  return inTransaction(async (client) => {
    const {
      rows: [payment],
    } = await client.query<{
      order_id: number;
      amount_vnd: string;
      status: string;
    }>(
      `SELECT order_id, amount_vnd, status
       FROM public.payments
       WHERE provider_ref = $1
       FOR UPDATE`,
      [data.ref],
    );

    if (!payment) {
      return {
        RspCode: "01",
        Message: "Order not found",
      };
    }

    if (Number(payment.amount_vnd) !== data.amountVnd) {
      return {
        RspCode: "04",
        Message: "Invalid amount",
      };
    }

    if (payment.status !== "pending") {
      return {
        RspCode: "02",
        Message: "Order already confirmed",
      };
    }

    const update = await client.query(
      `UPDATE public.orders
       SET status = $2
       WHERE id = $1
         AND status = 'pending_payment'`,
      [
        payment.order_id,
        data.paid ? "paid" : "payment_failed",
      ],
    );

    if (update.rowCount !== 1) {
      throw new Error(
        "Trạng thái đơn không khớp giao dịch.",
      );
    }

    for (const line of await orderLines(
      client,
      payment.order_id,
    )) {
      const updated = await client.query(
        `UPDATE public.product_variants
         SET reserved_qty = reserved_qty - $2,
             stock_on_hand = stock_on_hand - $3
         WHERE id = $1
           AND reserved_qty >= $2
           AND stock_on_hand >= $3`,
        [
          line.variant_id,
          line.quantity,
          data.paid ? line.quantity : 0,
        ],
      );

      if (updated.rowCount !== 1) {
        throw new Error(
          "Tồn kho đã giữ không khớp đơn hàng.",
        );
      }
    }

    await client.query(
      `UPDATE public.payments
       SET status = $2,
           provider_transaction = $3,
           updated_at = now()
       WHERE provider_ref = $1`,
      [
        data.ref,
        data.paid ? "paid" : "failed",
        data.paid ? data.transaction : null,
      ],
    );

    return {
      RspCode: "00",
      Message: "Confirm success",
    };
  });
}

// Xử lý IPN do VNPAY gửi về
export async function recordVnpayIpn(
  params: URLSearchParams,
) {
  const verified = verifiedVnpayQuery(params, true);

  if (!verified) {
    return {
      RspCode: "97",
      Message: "Invalid checksum",
    };
  }

  const response = String(
    verified.vnp_ResponseCode,
  );

  const status = String(
    verified.vnp_TransactionStatus ?? "",
  );

  if (
    !/^\d{1,2}$/.test(response) ||
    !/^\d{1,2}$/.test(status)
  ) {
    return {
      RspCode: "99",
      Message: "Invalid status",
    };
  }

  const paid =
    verified.isSuccess &&
    Number(status) === 0;

  const amountVnd = parseVnpayAmount(params.get("vnp_Amount"));

  if (amountVnd === null) {
    return {
      RspCode: "04",
      Message: "Invalid amount",
    };
  }

  return applyVerifiedPayment({
    ref: verified.vnp_TxnRef,
    amountVnd,
    paid,
    transaction: String(
      verified.vnp_TransactionNo ?? "",
    ),
  });
}

// Tạo chữ ký HMAC SHA512
function queryHash(secret: string, data: string) {
  return createHmac("sha512", secret)
    .update(data, "utf8")
    .digest("hex");
}

// So sánh chữ ký an toàn
function validQueryHash(
  expected: string,
  received: string,
) {
  if (!/^[a-fA-F0-9]{128}$/.test(received)) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(received, "hex"),
  );
}

const queryResponseFields = [
  "vnp_ResponseId",
  "vnp_Command",
  "vnp_ResponseCode",
  "vnp_Message",
  "vnp_TmnCode",
  "vnp_TxnRef",
  "vnp_Amount",
  "vnp_BankCode",
  "vnp_PayDate",
  "vnp_TransactionNo",
  "vnp_TransactionType",
  "vnp_TransactionStatus",
  "vnp_OrderInfo",
  "vnp_PromotionCode",
  "vnp_PromotionAmount",
] as const;

// Chủ động truy vấn kết quả thanh toán
export async function queryVnpayPayment(
  ref: string,
  userId: string,
) {
  if (!/^[0-9a-f]{32}$/.test(ref)) {
    return;
  }

  const tmnCode = process.env.VNPAY_TMN_CODE;
  const secret = process.env.VNPAY_HASH_SECRET;

  const host =
    process.env.VNPAY_HOST ||
    "https://sandbox.vnpayment.vn";

  if (!tmnCode || !secret) {
    throw new PaymentError(
      "Chưa cấu hình VNPAY Sandbox.",
    );
  }

  if (
    ![
      "https://sandbox.vnpayment.vn",
      "https://sandbox.vnpaytest.vn",
    ].includes(host)
  ) {
    throw new PaymentError(
      "Địa chỉ VNPAY không hợp lệ.",
    );
  }

  // Kiểm tra quyền sở hữu đơn và giới hạn
  // truy vấn một lần mỗi 10 giây.
  const {
    rows: [payment],
  } = await db.query<{
    order_id: number;
    amount_vnd: string;
    checkout_url: string;
  }>(
    `UPDATE public.payments p
     SET updated_at = now()
     FROM public.orders o
     WHERE o.id = p.order_id
       AND o.user_id = $2
       AND p.provider_ref = $1
       AND p.status = 'pending'
       AND o.status = 'pending_payment'
       AND p.updated_at <=
           now() - interval '10 seconds'
     RETURNING
       p.order_id,
       p.amount_vnd,
       p.checkout_url`,
    [ref, userId],
  );

  if (!payment) {
    return;
  }

  const checkout = new URL(payment.checkout_url);

  // Chỉ truy vấn giao dịch của merchant hiện tại.
  if (
    checkout.origin !== host ||
    checkout.searchParams.get("vnp_TmnCode") !==
      tmnCode ||
    checkout.searchParams.get("vnp_TxnRef") !== ref
  ) {
    throw new PaymentError(
      "Giao dịch không thuộc cấu hình VNPAY hiện tại.",
    );
  }

  // Lấy thời điểm tạo giao dịch gốc từ URL
  // thanh toán đã lưu trong PostgreSQL.
  const transactionDate =
    checkout.searchParams.get("vnp_CreateDate");

  if (
    !transactionDate ||
    !/^\d{14}$/.test(transactionDate)
  ) {
    throw new PaymentError(
      "Không xác định được ngày tạo giao dịch.",
    );
  }

  const serverIp =
    process.env.VNPAY_QUERY_IP || "127.0.0.1";

  if (!isIP(serverIp)) {
    throw new PaymentError(
      "IP truy vấn VNPAY không hợp lệ.",
    );
  }

  const request = {
    vnp_RequestId: randomUUID().replaceAll("-", ""),
    vnp_Version: "2.1.0",
    vnp_Command: "querydr",
    vnp_TmnCode: tmnCode,
    vnp_TxnRef: ref,
    vnp_TransactionDate: transactionDate,
    vnp_CreateDate: String(
      vietnamTime(new Date()),
    ),
    vnp_IpAddr: serverIp,
    vnp_OrderInfo: `Query Fashion Fit FF-${payment.order_id}`,
  };

  const signData = [
    request.vnp_RequestId,
    request.vnp_Version,
    request.vnp_Command,
    request.vnp_TmnCode,
    request.vnp_TxnRef,
    request.vnp_TransactionDate,
    request.vnp_CreateDate,
    request.vnp_IpAddr,
    request.vnp_OrderInfo,
  ].join("|");

  const response = await fetch(
    new URL(
      "/merchant_webapi/api/transaction",
      host,
    ),
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        ...request,
        vnp_SecureHash: queryHash(
          secret,
          signData,
        ),
      }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    },
  );

  if (!response.ok) {
    console.warn(
      "VNPAY QueryDR HTTP:",
      response.status,
    );
    return;
  }

  const result = await response.json();

  if (
    !result ||
    typeof result !== "object" ||
    Array.isArray(result)
  ) {
    return;
  }

  const values = result as Record<
    string,
    unknown
  >;

  const get = (key: string) => {
    const value = values[key];

    return typeof value === "string" ||
      typeof value === "number"
      ? String(value)
      : "";
  };

  const responseSignData =
    queryResponseFields
      .map((field) => get(field))
      .join("|");

  const expected = queryHash(
    secret,
    responseSignData,
  );

  if (
    !validQueryHash(
      expected,
      get("vnp_SecureHash"),
    )
  ) {
console.warn("VNPAY QueryDR: Invalid checksum", {
  responseCode: get("vnp_ResponseCode"),
  message: get("vnp_Message"),
  transactionStatus: get("vnp_TransactionStatus"),
  command: get("vnp_Command"),
  responseFields: Object.keys(values),
  signatureLength: get("vnp_SecureHash").length,
  merchantMatches: get("vnp_TmnCode") === tmnCode,
  referenceMatches: get("vnp_TxnRef") === ref,
  queryEndpoint: new URL(
    "/merchant_webapi/api/transaction",
    host,
  ).toString(),
});
    return;
  }

  if (
    get("vnp_Command") !== "querydr" ||
    get("vnp_TmnCode") !== tmnCode ||
    get("vnp_TxnRef") !== ref ||
    !get("vnp_ResponseId")
  ) {
    console.warn(
      "VNPAY QueryDR: Invalid transaction data",
    );
    return;
  }

  const responseCode = get("vnp_ResponseCode");
  const transactionStatus = get(
    "vnp_TransactionStatus",
  );

  console.log(
    "VNPAY QueryDR:",
    {
      orderId: payment.order_id,
      responseCode,
      transactionStatus,
    },
  );

  // Chỉ xác nhận thanh toán khi VNPAY
  // trả về thành công.
  // Các trạng thái chưa rõ vẫn giữ pending.
  if (
    !/^0{1,2}$/.test(responseCode) ||
    !/^0{1,2}$/.test(transactionStatus) ||
    !/^0?1$/.test(
      get("vnp_TransactionType"),
    )
  ) {
    return;
  }

  const amountVnd = parseVnpayAmount(get("vnp_Amount"));

  if (
    amountVnd === null ||
    amountVnd !== Number(payment.amount_vnd)
  ) {
    console.warn(
      "VNPAY QueryDR: Invalid amount",
    );
    return;
  }

  const applied = await applyVerifiedPayment({
    ref,
    amountVnd,
    paid: true,
    transaction: get("vnp_TransactionNo"),
  });

  console.log(
    "VNPAY QueryDR confirmation:",
    applied.RspCode,
  );
}
