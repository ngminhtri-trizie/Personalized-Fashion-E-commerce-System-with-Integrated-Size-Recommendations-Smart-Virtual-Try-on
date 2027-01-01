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
  // Kiểm tra phiên đăng nhập
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  // Kiểm tra quyền quản trị
  if (session.user.role !== "admin") {
    return (
      <section className="space-y-4 rounded-xl border p-6">
        <h1 className="text-2xl font-semibold">
          Bạn không có quyền quản trị sản phẩm
        </h1>

        <Link href="/products" className="underline">
          Về danh mục sản phẩm
        </Link>

        <SignOutButton />
      </section>
    );
  }

  // Lấy danh sách sản phẩm
  const products = await listProducts();

  return (
    <>
      {/* Tiêu đề trang quản trị */}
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

      {/* Thanh điều hướng */}
      <nav className="flex flex-wrap gap-3">
        <Link
          href="/"
          className="rounded-lg border px-4 py-2 hover:bg-gray-100"
        >
          Trang chủ
        </Link>

        <Link
          href="/admin/products"
          className="rounded-lg bg-[#414a34] px-4 py-2 text-white"
        >
          Quản lý sản phẩm
        </Link>

        <Link
          href="/admin/orders"
          className="rounded-lg border px-4 py-2 hover:bg-gray-100"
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

      {/* Form thêm sản phẩm */}
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">
          Thêm sản phẩm mới
        </h2>

        <ProductForm />
      </section>

      {/* Danh sách sản phẩm */}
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
                    <div className="flex flex-wrap justify-center gap-3">

                      <Link
                        href={`/products/${product.slug}`}
                        className="rounded-lg border px-3 py-2 hover:bg-gray-100"
                      >
                        Xem
                      </Link>

                      <Link
                        href={`/admin/products/${product.id}`}
                        className="rounded-lg bg-[#414a34] px-3 py-2 text-white hover:bg-[#303826]"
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