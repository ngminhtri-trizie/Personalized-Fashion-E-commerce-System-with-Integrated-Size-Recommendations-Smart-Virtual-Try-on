import { Suspense } from "react";
import { connection } from "next/server";
import { listProducts } from "@/lib/catalog";

const formatPrice = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
});

async function ProductList() {
  await connection();
  const products = await listProducts();

  if (products.length === 0) {
    return <p>Hiện chưa có sản phẩm.</p>;
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <li key={product.id} className="rounded-lg border p-5">
          <h2 className="text-lg font-semibold">{product.name}</h2>
          <p className="mt-2">{formatPrice.format(product.priceVnd)}</p>
        </li>
      ))}
    </ul>
  );
}

export default function ProductsPage() {
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-6 py-12">
      <h1 className="text-3xl font-semibold">Sản phẩm Fashion Fit</h1>
      <Suspense fallback={<p>Đang tải sản phẩm…</p>}>
        <ProductList />
      </Suspense>
    </main>
  );
}