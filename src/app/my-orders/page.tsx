
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

type CustomerOrder = {
  id: number;
  total_vnd: string;
  status: string;
  payment_status: string | null;
};

const formatPrice = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

function orderStatus(status: string) {
  const labels: Record<string, string> = {
    pending_payment: "Chờ thanh toán",
    paid: "Đã thanh toán",
    payment_failed: "Thanh toán thất bại",
    pending: "Chờ xử lý",
    processing: "Đang xử lý",
    confirmed: "Đã xác nhận",
    shipping: "Đang giao hàng",
    shipped: "Đã gửi hàng",
    delivered: "Đã giao hàng",
    completed: "Hoàn thành",
    cancelled: "Đã hủy",
  };

  return labels[status] ?? status;
}

function statusStyle(status: string) {
  if (
    ["paid", "delivered", "completed"].includes(status)
  ) {
    return "bg-green-100 text-green-700";
  }

  if (
    ["payment_failed", "cancelled"].includes(status)
  ) {
    return "bg-red-100 text-red-700";
  }

  return "bg-amber-100 text-amber-700";
}

function paymentStatus(status: string | null) {
  if (status === "paid") return "Đã thanh toán";
  if (status === "failed") return "Thất bại";
  if (status === "pending") return "Chờ xác nhận";

  return "Chưa ghi nhận thanh toán";
}

async function CustomerOrders() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const { rows: orders } =
    await db.query<CustomerOrder>(
      `SELECT
         o.id,
         o.total_vnd,
         o.status,
         p.status AS payment_status
       FROM public.orders o
       LEFT JOIN public.payments p
         ON p.order_id = o.id
       WHERE o.user_id = $1
       ORDER BY o.id DESC`,
      [session.user.id],
    );

  return (
    <section className="space-y-6">

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-3xl font-bold">
            Đơn hàng của tôi
          </h1>

          <p className="mt-2 text-gray-500">
            Xin chào, {session.user.name}
          </p>
        </div>

        <Link
          href="/"
          className="rounded-lg border px-4 py-2"
        >
          Trang chủ
        </Link>

      </header>

      <div className="rounded-xl bg-gray-50 p-5">
        <p className="text-sm text-gray-500">
          Tổng số đơn hàng
        </p>

        <p className="mt-2 text-3xl font-bold">
          {orders.length}
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="space-y-5 rounded-xl border px-5 py-12 text-center">

          <h2 className="text-xl font-semibold">
            Bạn chưa có đơn hàng nào
          </h2>

          <Link
            href="/products"
            className="inline-block rounded-lg bg-[#414a34] px-5 py-3 text-white"
          >
            Khám phá sản phẩm
          </Link>

        </div>
      ) : (
        <div className="space-y-4">

          {orders.map((order) => (
            <article
              key={order.id}
              className="space-y-4 rounded-xl border p-5"
            >

              <div className="flex flex-wrap items-center justify-between gap-3">

                <h2 className="text-lg font-semibold">
                  Đơn hàng FF-{order.id}
                </h2>

                <span
                  className={`rounded-full px-3 py-1 text-sm font-medium ${statusStyle(order.status)}`}
                >
                  {orderStatus(order.status)}
                </span>

              </div>

              <hr className="border-gray-200" />

              <div className="flex justify-between gap-4">

                <span className="text-gray-500">
                  Thanh toán
                </span>

                <span className="font-medium">
                  {paymentStatus(order.payment_status)}
                </span>

              </div>

              <div className="flex justify-between gap-4">

                <span className="text-gray-500">
                  Tổng tiền
                </span>

                <strong className="text-xl">
                  {formatPrice.format(
                    Number(order.total_vnd),
                  )}
                </strong>

              </div>

            </article>
          ))}

        </div>
      )}

      <Link
        href="/products"
        className="inline-block rounded-lg bg-[#414a34] px-5 py-3 text-white"
      >
        Tiếp tục mua sắm
      </Link>

    </section>
  );
}

export default function MyOrdersPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 py-10">

      <Suspense
        fallback={<p>Đang tải đơn hàng...</p>}
      >
        <CustomerOrders />
      </Suspense>

    </main>
  );
}
