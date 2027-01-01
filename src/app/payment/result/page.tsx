
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

import {
  verifiedVnpayQuery,
  queryVnpayPayment,
} from "@/lib/vnpay-payment";

type Props = {
  searchParams: Promise<
    Record<string, string | string[] | undefined>
  >;
};

// Server Action kiểm tra thanh toán
async function checkPayment(ref: string) {
  "use server";

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  try {
    await queryVnpayPayment(
      ref,
      session.user.id,
    );
  } catch {
    console.error(
      "Chưa thể truy vấn giao dịch VNPAY.",
    );
  }

  revalidatePath("/payment/result");
}

async function Result({
  searchParams,
}: Props) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const query = new URLSearchParams();

  for (const [name, value] of Object.entries(
    await searchParams,
  )) {
    if (typeof value === "string") {
      query.set(name, value);
    } else if (Array.isArray(value)) {
      return (
        <p>Dữ liệu giao dịch không hợp lệ.</p>
      );
    }
  }

  const verified = verifiedVnpayQuery(
    query,
    false,
  );

  if (!verified) {
    return (
      <p>
        Không xác minh được thông báo từ VNPAY.
      </p>
    );
  }

  const {
    rows: [order],
  } = await db.query<{
    id: number;
    status: string;
    total_vnd: string;
  }>(
    `SELECT
       o.id,
       p.status,
       o.total_vnd
     FROM public.payments p
     JOIN public.orders o
       ON o.id = p.order_id
     WHERE p.provider_ref = $1
       AND o.user_id = $2`,
    [
      verified.vnp_TxnRef,
      session.user.id,
    ],
  );

  if (!order) {
    return (
      <p>
        Không tìm thấy giao dịch của tài khoản này.
      </p>
    );
  }

  const total = new Intl.NumberFormat(
    "vi-VN",
    {
      style: "currency",
      currency: "VND",
    },
  ).format(Number(order.total_vnd));

  const paid = order.status === "paid";
  const failed = order.status === "failed";

  return (
    <section className="space-y-6">

      <div className="flex justify-center">
        <div
          className={`flex h-20 w-20
            items-center justify-center
            rounded-full text-4xl font-bold
            ${
              paid
                ? "bg-green-100 text-green-700"
                : failed
                  ? "bg-red-100 text-red-700"
                  : "bg-amber-100 text-amber-700"
            }`}
        >
          {paid ? "✓" : failed ? "×" : "…"}
        </div>
      </div>

      <div className="space-y-2 text-center">

        <h2 className="text-2xl font-bold">
          {paid
            ? "Thanh toán thành công!"
            : failed
              ? "Thanh toán không thành công"
              : "Đang xác nhận thanh toán"}
        </h2>

        <p className="text-gray-500">
          {paid
            ? "Cảm ơn bạn đã mua hàng tại Fashion Fit."
            : failed
              ? "Giao dịch chưa hoàn tất."
              : "Hệ thống đang kiểm tra kết quả giao dịch với VNPAY."}
        </p>

      </div>

      <div className="space-y-4 rounded-xl border p-5">

        <div className="flex justify-between gap-3">
          <span>Mã đơn hàng</span>

          <strong>FF-{order.id}</strong>
        </div>

        <div className="flex justify-between gap-3">
          <span>Tổng thanh toán</span>

          <strong>{total}</strong>
        </div>

        <div className="flex justify-between gap-3">
          <span>Phương thức</span>

          <strong>VNPAY Sandbox</strong>
        </div>

        <div className="flex justify-between gap-3">
          <span>Trạng thái</span>

          <span
            className={
              paid
                ? "font-semibold text-green-600"
                : failed
                  ? "font-semibold text-red-600"
                  : "font-semibold text-amber-600"
            }
          >
            {paid
              ? "Đã thanh toán"
              : failed
                ? "Thất bại"
                : "Đang xác nhận"}
          </span>
        </div>

      </div>

      {!paid && !failed && (
        <form
          action={checkPayment.bind(
            null,
            verified.vnp_TxnRef,
          )}
          className="space-y-3"
        >

          <button
            type="submit"
            className="w-full rounded-lg
              bg-[#414a34] px-5 py-3
              font-semibold text-white
              hover:bg-[#343c2b]"
          >
            Kiểm tra thanh toán
          </button>

          <p className="text-center text-sm text-gray-500">
            Vui lòng đợi ít nhất 10 giây
            giữa các lần kiểm tra.
            Không thanh toán lại đơn hàng
            khi chưa có kết quả xác nhận.
          </p>

        </form>
      )}

      <Link
        href="/products"
        className="block w-full rounded-lg
          border px-5 py-3 text-center
          font-medium"
      >
        Tiếp tục mua sắm
      </Link>

      <p className="text-center text-xs text-gray-500">
        Đây là giao dịch kiểm thử VNPAY Sandbox.
      </p>

    </section>
  );
}

export default function PaymentResultPage(
  props: Props,
) {
  return (
    <main className="mx-auto max-w-xl px-5 py-12">

      <div className="space-y-6 rounded-2xl border p-6 shadow-sm sm:p-8">

        <h1 className="text-center text-2xl font-semibold">
          Kết quả thanh toán
        </h1>

        <Suspense
          fallback={
            <p className="text-center">
              Đang kiểm tra giao dịch…
            </p>
          }
        >
          <Result {...props} />
        </Suspense>

      </div>

    </main>
  );
}
