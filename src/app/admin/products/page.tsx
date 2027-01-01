import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { auth } from "@/lib/auth";
import { listProducts } from "@/lib/catalog";

import { SignOutButton } from "@/components/account-controls";
import { ProductForm } from "./product-form";

const formatPrice = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

async function AdminProducts() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "admin") {
    return (
      <section className="space-y-4 rounded-xl border p-6">

        <h1 className="text-2xl font-semibold">
          Bạn không có quyền quản trị sản phẩm
        </h1>

        <Link
          href="/products"
          className="underline"
        >
          Về danh mục sản phẩm
        </Link>

        <SignOutButton />

      </section>
    );
  }

  const products = await listProducts();

  return (
    <>

      <header className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h1 className="text-3xl font-bold">
            Quản trị sản phẩm
          </h1>

          <p className="mt-1 text-gray-500">
            Quản lý cửa hàng Fashion Fit
          </p>
        </div>

        <SignOutButton />

      </header>

      <nav className="flex flex-wrap gap-3">

        <Link
          href="/"
          className="rounded-lg border px-4 py-2 hover:bg-gray-100"
        >
          Trang chủ
        </Link>

        <Link
          href="/admin/orders"
          className="rounded-lg bg-[#414a34] px-4 py-2 text-white"
        >
          Quản lý đơn hàng
        </Link>

        <Link
          href="/products"
          className="rounded-lg border px-4 py-2 hover:bg-gray-100"
        >
          Xem cửa hàng
        </Link>

      </nav>

      <section className="space-y-4">

        <h2 className="text-2xl font-semibold">
          Thêm sản phẩm mới
        </h2>

        <ProductForm />

      </section>

      <section className="space-y-4 rounded-xl border p-5">

        <h2 className="text-2xl font-semibold">
          Danh sách sản phẩm ({products.length})
        </h2>

        <div className="overflow-x-auto">

          <table className="w-full border-collapse text-sm">

            <thead className="bg-[#414a34] text-white">
              <tr>
                <th className="p-3 text-left">ID</th>
                <th className="p-3 text-left">Sản phẩm</th>
                <th className="p-3 text-left">Giá bán</th>
                <th className="p-3 text-center">Thao tác</th>
              </tr>
            </thead>

            <tbody>

              {products.map((product) => (
                <tr
                  key={product.id}
                  className="border-b hover:bg-gray-50"
                >

                  <td className="p-3">
                    {product.id}
                  </td>

                  <td className="p-3 font-medium">
                    {product.name}
                  </td>

                  <td className="p-3">
                    {formatPrice.format(product.priceVnd)}
                  </td>

                  <td className="p-3">

                    <div className="flex justify-center gap-3">

                      <Link
                        href={`/products/${product.slug}`}
                        className="rounded border px-3 py-2"
                      >
                        Xem
                      </Link>

                      <Link
                        href={`/admin/products/${product.id}`}
                        className="rounded bg-[#414a34] px-3 py-2 text-white"
                      >
                        Sửa
                      </Link>

                    </div>

                  </td>

                </tr>
              ))}

              {products.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="p-6 text-center text-gray-500"
                  >
                    Chưa có sản phẩm.
                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

      </section>

    </>
  );
}

export default function AdminProductsPage() {
  return (
    <main className="mx-auto max-w-7xl space-y-8 px-5 py-10">

      <Suspense fallback={<p>Đang tải trang quản trị…</p>}>
        <AdminProducts />
      </Suspense>

    </main>
  );
}