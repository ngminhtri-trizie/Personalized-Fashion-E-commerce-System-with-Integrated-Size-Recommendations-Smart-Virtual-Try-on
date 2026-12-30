import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

const steps: Record<string, { next: string; label: string }> = {
  new: { next: "processing", label: "Đóng gói đơn" },
  processing: { next: "shipped", label: "Gửi hàng" },
  shipped: { next: "delivered", label: "Xác nhận đã giao" },
};

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/products");
}

async function advanceOrder(id: number, current: string, next: string) {
  "use server";
  await requireAdmin();

  if (!Number.isInteger(id) || id < 1 || id > 2147483647 ||
      !Object.hasOwn(steps, current) || steps[current]?.next !== next) return;

  await db.query(
    `UPDATE public.orders SET fulfillment_status=$1
     WHERE id=$2 AND fulfillment_status=$3 AND status='paid'`,
    [next, id, current],
  );
  revalidatePath("/admin/orders");
}

async function OrderList() {
  await requireAdmin();

  const { rows } = await db.query<{
    id: number; customer_name: string; total_vnd: string; status: string; fulfillment_status: string;
    items: { product: string; color: string; size: string; quantity: number }[];
  }>(`
    SELECT o.id, o.customer_name, o.total_vnd, o.status, o.fulfillment_status,
      COALESCE(json_agg(json_build_object(
        'product', i.product_name, 'color', i.color,
        'size', i.size, 'quantity', i.quantity
      ) ORDER BY i.variant_id) FILTER (WHERE i.variant_id IS NOT NULL), '[]') AS items
    FROM (SELECT * FROM public.orders ORDER BY id DESC LIMIT 50) o
    LEFT JOIN public.order_items i ON i.order_id = o.id
    GROUP BY o.id, o.customer_name, o.total_vnd, o.status, o.fulfillment_status
    ORDER BY o.id DESC
  `);
  const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

  return (
    <main className="mx-auto max-w-3xl space-y-4 p-5">
      <Link className="mr-4 underline" href="/admin/dashboard">Thống kê</Link>
      <Link href="/admin/products" className="underline">Quản trị sản phẩm</Link>
      <h1 className="text-2xl font-semibold">Quản lý đơn hàng</h1>
      {rows.length === 0 && <p>Chưa có đơn hàng.</p>}
      {rows.map((order) => {
        const step = Object.hasOwn(steps, order.fulfillment_status)
          ? steps[order.fulfillment_status] : undefined;

        return (
          <details className="rounded border p-3" key={order.id}>
            <summary className="cursor-pointer">
              FF-{order.id} · {order.customer_name} · {money.format(Number(order.total_vnd))}
              {" · "}{order.status}{" · "}{order.fulfillment_status}
            </summary>
            <ul className="list-disc pl-5">
              {order.items.map((item, index) => (
                <li key={index}>{item.product} · {item.color} · {item.size} · {item.quantity} chiếc</li>
              ))}
            </ul>
            {order.status === "paid" && step && (
              <form action={advanceOrder.bind(null, order.id, order.fulfillment_status, step.next)}>
                <button className="mt-2 rounded bg-[#414a34] p-2 text-white">{step.label}</button>
              </form>
            )}
          </details>
        );
      })}
    </main>
  );
}

export default function AdminOrdersPage() {
  return <Suspense fallback={<p>Đang tải đơn hàng…</p>}><OrderList /></Suspense>;
}
