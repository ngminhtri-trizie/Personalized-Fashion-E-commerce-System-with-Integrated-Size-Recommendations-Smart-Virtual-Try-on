import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifiedVnpayQuery } from "@/lib/vnpay-payment";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Result({ searchParams }: Props) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    if (typeof value === "string") query.set(name, value);
  }

  const verified = verifiedVnpayQuery(query, false);
  if (!verified) return <p>Không xác minh được thông báo từ Sandbox.</p>;

  const { rows: [order] } = await db.query<{ id: number; status: string }>(
    `SELECT o.id, p.status FROM public.payments p
     JOIN public.orders o ON o.id=p.order_id
     WHERE p.provider_ref=$1 AND o.user_id=$2`,
    [verified.vnp_TxnRef, session.user.id],
  );

  if (!order) return <p>Không tìm thấy giao dịch của tài khoản này.</p>;

  return (
    <>
      <p>Đơn <strong>FF-{order.id}</strong></p>
      {order.status === "paid" ? <p>Đã thanh toán Sandbox.</p>
        : order.status === "failed" ? <p>Thanh toán không thành công.</p>
        : <p>Đang chờ máy chủ VNPAY xác nhận. Tải lại trang sau ít phút.</p>}
    </>
  );
}

export default function PaymentResultPage(props: Props) {
  return (
    <main className="mx-auto max-w-xl space-y-3 p-5">
      <h1 className="text-2xl font-semibold">Kết quả thanh toán</h1>
      <Suspense fallback={<p>Đang kiểm tra giao dịch…</p>}><Result {...props} /></Suspense>
      <Link href="/products" className="underline">Về danh mục</Link>
    </main>
  );
}
