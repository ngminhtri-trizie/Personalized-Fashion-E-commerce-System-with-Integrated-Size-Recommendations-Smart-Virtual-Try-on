import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Suspense } from "react";

import { auth } from "@/lib/auth";

import {
  getAdminReturnRequests,
  updateReturnRequest,
  returnStatusLabel,
} from "@/lib/returns";

type Props = {
  searchParams: Promise<{
    result?: string;
  }>;
};

async function requireAdmin() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "admin") {
    redirect("/");
  }

  return session;
}

async function handleReturn(formData: FormData) {
  "use server";

  const session = await requireAdmin();

  const requestId = Number(
    formData.get("requestId"),
  );

  const status = formData.get("status");

  const adminNote = String(
    formData.get("adminNote") ?? "",
  ).trim();

  if (
    !Number.isInteger(requestId) ||
    requestId < 1 ||
    requestId > 2147483647 ||
    (
      status !== "approved" &&
      status !== "rejected" &&
      status !== "completed"
    ) ||
    adminNote.length > 1000 ||
    (
      status === "rejected" &&
      adminNote.length === 0
    )
  ) {
    redirect("/admin/returns?result=invalid");
  }

  const success = await updateReturnRequest(
    requestId,
    status,
    adminNote,
    session.user.id,
  );

  revalidatePath("/admin/returns");
  revalidatePath("/returns");

  redirect(
    success
      ? "/admin/returns?result=success"
      : "/admin/returns?result=failed",
  );
}

async function AdminReturnContent({
  searchParams,
}: Props) {
  await requireAdmin();

  const { result } = await searchParams;

  const requests = await getAdminReturnRequests();

  const pending = requests.filter(
    (request) => request.status === "pending",
  ).length;

  const approved = requests.filter(
    (request) => request.status === "approved",
  ).length;

  const completed = requests.filter(
    (request) => request.status === "completed",
  ).length;

  const rejected = requests.filter(
    (request) => request.status === "rejected",
  ).length;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">

      <div className="mb-8 flex items-center justify-between">

        <div>
          <h1 className="text-3xl font-bold">
            Quản lý đổi trả hàng
          </h1>

          <p className="mt-2 text-gray-500">
            Xem xét và xử lý yêu cầu của khách hàng.
          </p>
        </div>

        <Link
          href="/admin/products"
          className="rounded-lg border px-5 py-3"
        >
          Quản lý sản phẩm
        </Link>

      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 md:grid-cols-4">

        <div className="rounded-xl bg-yellow-100 p-5">
          <p>Chờ xử lý</p>
          <strong className="text-3xl">{pending}</strong>
        </div>

        <div className="rounded-xl bg-blue-100 p-5">
          <p>Đã duyệt</p>
          <strong className="text-3xl">{approved}</strong>
        </div>

        <div className="rounded-xl bg-green-100 p-5">
          <p>Hoàn tất</p>
          <strong className="text-3xl">{completed}</strong>
        </div>

        <div className="rounded-xl bg-red-100 p-5">
          <p>Từ chối</p>
          <strong className="text-3xl">{rejected}</strong>
        </div>

      </div>

      {result === "success" && (
        <p
          role="status"
          className="mb-6 rounded-lg bg-green-100 p-4 text-green-800"
        >
          Cập nhật yêu cầu thành công.
        </p>
      )}

      {result === "invalid" && (
        <p
          role="alert"
          className="mb-6 rounded-lg bg-red-100 p-4 text-red-700"
        >
          Dữ liệu không hợp lệ.
          Khi từ chối phải nhập lý do.
        </p>
      )}

      {result === "failed" && (
        <p
          role="alert"
          className="mb-6 rounded-lg bg-red-100 p-4 text-red-700"
        >
          Không thể chuyển trạng thái yêu cầu này.
        </p>
      )}

      {requests.length === 0 && (
        <p>Chưa có yêu cầu đổi trả hàng.</p>
      )}

      <div className="space-y-5">

        {requests.map((request) => (
          <article
            key={request.id}
            className="rounded-xl border bg-white p-6"
          >

            <div className="flex items-center justify-between">

              <h2 className="text-xl font-bold">
                Yêu cầu #{request.id}
              </h2>

              <span className="rounded-full bg-gray-100 px-4 py-2">
                {returnStatusLabel(request.status)}
              </span>

            </div>

            <div className="my-5 space-y-3">

              <p>
                <strong>Đơn hàng: </strong>
                FF-{request.orderId}
              </p>

              <p>
                <strong>Khách hàng: </strong>
                {request.customerName}
              </p>

              <p>
                <strong>Loại yêu cầu: </strong>

                {request.requestType === "exchange"
                  ? "Đổi hàng"
                  : "Trả hàng"}
              </p>

              <p>
                <strong>Ngày gửi: </strong>

                {new Date(request.createdAt).toLocaleString(
                  "vi-VN",
                  { timeZone: "Asia/Ho_Chi_Minh" },
                )}
              </p>

              <p>
                <strong>Lý do: </strong>
                {request.reason}
              </p>

              {request.adminNote && (
                <p>
                  <strong>Phản hồi: </strong>
                  {request.adminNote}
                </p>
              )}

            </div>

            {(
              request.status === "pending" ||
              request.status === "approved"
            ) && (
              <form
                action={handleReturn}
                className="space-y-4"
              >
                <input
                  type="hidden"
                  name="requestId"
                  value={request.id}
                />

                <label className="block">

                  <span className="font-medium">
                    Ghi chú xử lý
                  </span>

                  <textarea
                    name="adminNote"
                    rows={3}
                    maxLength={1000}
                    defaultValue={request.adminNote ?? ""}
                    placeholder="Nhập phản hồi cho khách hàng..."
                    className="mt-2 w-full rounded-lg border p-3"
                  />

                </label>

                <div className="flex flex-wrap gap-3">

                  {request.status === "pending" && (
                    <>
                      <button
                        type="submit"
                        name="status"
                        value="approved"
                        className="rounded-lg bg-green-700 px-5 py-3 text-white"
                      >
                        Chấp nhận
                      </button>

                      <button
                        type="submit"
                        name="status"
                        value="rejected"
                        className="rounded-lg bg-red-700 px-5 py-3 text-white"
                      >
                        Từ chối
                      </button>
                    </>
                  )}

                  {request.status === "approved" && (
                    <button
                      type="submit"
                      name="status"
                      value="completed"
                      className="rounded-lg bg-[#404831] px-5 py-3 text-white"
                    >
                      Xác nhận hoàn tất
                    </button>
                  )}

                </div>
              </form>
            )}

          </article>
        ))}

      </div>

    </main>
  );
}

export default function AdminReturnsPage(props: Props) {
  return (
    <Suspense fallback={<p>Đang tải yêu cầu...</p>}>
      <AdminReturnContent {...props} />
    </Suspense>
  );
}