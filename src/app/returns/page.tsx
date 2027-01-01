import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { auth } from "@/lib/auth";

import {
  createReturnRequest,
  getCustomerReturnOrders,
  returnStatusLabel,
} from "@/lib/returns";

const currency = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

type Props = {
  searchParams: Promise<{
    result?: string;
  }>;
};

async function submitReturn(formData: FormData) {
  "use server";

  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const orderId = Number(formData.get("orderId"));

  const requestType = formData.get("requestType");

  const reason = String(
    formData.get("reason") ?? "",
  ).trim();

  if (
    !Number.isInteger(orderId) ||
    orderId < 1 ||
    orderId > 2147483647 ||
    (
      requestType !== "exchange" &&
      requestType !== "return"
    ) ||
    reason.length < 10 ||
    reason.length > 1000
  ) {
    redirect("/returns?result=invalid");
  }

  const success = await createReturnRequest(
    session.user.id,
    orderId,
    requestType,
    reason,
  );

  revalidatePath("/returns");
  revalidatePath("/admin/returns");

  redirect(
    success
      ? "/returns?result=success"
      : "/returns?result=failed",
  );
}

async function ReturnContent({
  searchParams,
}: Props) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  const { result } = await searchParams;

  const orders = await getCustomerReturnOrders(
    session.user.id,
  );

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">

      <div className="mb-8 flex items-center justify-between">

        <div>
          <h1 className="text-3xl font-bold">
            Đổi trả hàng
          </h1>

          <p className="mt-2 text-gray-500">
            Xin chào, {session.user.name}
          </p>
        </div>

        <Link
          href="/"
          className="rounded-lg border px-5 py-3"
        >
          Trang chủ
        </Link>
      </div>

      {result === "success" && (
        <p
          role="status"
          className="mb-6 rounded-lg bg-green-100 p-4 text-green-800"
        >
          Gửi yêu cầu đổi trả thành công.
        </p>
      )}

      {result === "invalid" && (
        <p
          role="alert"
          className="mb-6 rounded-lg bg-red-100 p-4 text-red-700"
        >
          Thông tin yêu cầu không hợp lệ.
        </p>
      )}

      {result === "failed" && (
        <p
          role="alert"
          className="mb-6 rounded-lg bg-red-100 p-4 text-red-700"
        >
          Đơn hàng không đủ điều kiện hoặc đã gửi yêu cầu.
        </p>
      )}

      {orders.length === 0 && (
        <div className="rounded-xl bg-gray-100 p-8">
          Bạn chưa có đơn hàng đủ điều kiện đổi trả.
          Đơn hàng phải được thanh toán và giao thành công.
        </div>
      )}

      <div className="space-y-5">

        {orders.map((order) => (
          <article
            key={order.orderId}
            className="rounded-xl border bg-white p-6"
          >
            <div className="flex items-center justify-between">

              <h2 className="text-xl font-bold">
                Đơn hàng FF-{order.orderId}
              </h2>

              <strong>
                {currency.format(Number(order.totalVnd))}
              </strong>

            </div>

            <hr className="my-5" />

            {order.requestId !== null ? (
              <div className="space-y-3">

                <p>
                  <strong>Loại yêu cầu: </strong>

                  {order.requestType === "exchange"
                    ? "Đổi hàng"
                    : "Trả hàng"}
                </p>

                <p>
                  <strong>Lý do: </strong>

                  {order.reason}
                </p>

                <p>
                  <strong>Trạng thái: </strong>

                  {order.status
                    ? returnStatusLabel(order.status)
                    : ""}
                </p>

                <div className="rounded-lg bg-gray-100 p-4">

                  <strong>Phản hồi của cửa hàng</strong>

                  <p className="mt-2">
                    {order.adminNote || "Chưa có phản hồi."}
                  </p>

                </div>
              </div>
            ) : (
              <form
                action={submitReturn}
                className="space-y-4"
              >
                <input
                  type="hidden"
                  name="orderId"
                  value={order.orderId}
                />

                <label className="block">

                  <span className="font-medium">
                    Loại yêu cầu
                  </span>

                  <select
                    name="requestType"
                    required
                    className="mt-2 w-full rounded-lg border p-3"
                  >
                    <option value="exchange">
                      Đổi hàng
                    </option>

                    <option value="return">
                      Trả hàng
                    </option>

                  </select>
                </label>

                <label className="block">

                  <span className="font-medium">
                    Lý do đổi trả
                  </span>

                  <textarea
                    name="reason"
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={4}
                    placeholder="Nhập lý do đổi trả sản phẩm..."
                    className="mt-2 w-full rounded-lg border p-3"
                  />

                </label>

                <button
                  type="submit"
                  className="rounded-lg bg-[#404831] px-6 py-3 font-medium text-white"
                >
                  Gửi yêu cầu đổi trả
                </button>

              </form>
            )}

          </article>
        ))}

      </div>

    </main>
  );
}

export default function ReturnsPage(props: Props) {
  return (
    <Suspense fallback={<p>Đang tải yêu cầu...</p>}>
      <ReturnContent {...props} />
    </Suspense>
  );
}