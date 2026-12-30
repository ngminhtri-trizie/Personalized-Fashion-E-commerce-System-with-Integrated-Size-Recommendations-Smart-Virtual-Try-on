import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignOutButton } from "@/components/account-controls";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProductForm } from "./product-form";

async function AdminProducts() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  if (session.user.role !== "admin") {
    return (
      <>
        <h1 className="text-2xl font-semibold">Bạn đang đăng nhập bằng tài khoản khách</h1>
        <Link className="underline" href="/products">Về danh mục sản phẩm</Link>
        <SignOutButton />
      </>
    );
  }

  const { rows: products } = await db.query<{
    id: number; slug: string; name: string; is_active: boolean;
  }>("SELECT id,slug,name,is_active FROM public.products ORDER BY id DESC");
  return (
    <>
      <h1 className="text-3xl font-semibold">Quản trị sản phẩm</h1>
      <SignOutButton />
      <Link className="mr-4 underline" href="/admin/dashboard">Thống kê</Link>
      <Link className="underline" href="/admin/orders">Quản lý đơn hàng</Link>
      <ProductForm />
      <h2 className="text-xl font-semibold">Danh sách sản phẩm</h2>
      <ul className="list-disc pl-5">
        {products.map((product) => (
          <li key={product.id}>
            <Link className="underline" href={`/admin/products/${product.id}`}>Sửa {product.name}</Link>
            {!product.is_active && " · Đã ẩn"}
          </li>
        ))}
      </ul>
    </>
  );
}

export default function AdminProductsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-5 px-5 py-10">
      <Suspense fallback={<p>Đang kiểm tra tài khoản…</p>}>
        <AdminProducts />
      </Suspense>
    </main>
  );
}
