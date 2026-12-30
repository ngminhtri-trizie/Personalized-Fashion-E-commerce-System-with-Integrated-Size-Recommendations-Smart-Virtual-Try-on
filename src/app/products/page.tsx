import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProductCard, Storefront } from "@/components/fashion-storefront";
import { listProducts } from "@/lib/catalog";

type Filters = Promise<{ q?: string | string[]; sort?: string | string[] }>;

async function Catalog({ searchParams }: { searchParams: Filters }) {
  await connection();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim() : "";
  const sort = typeof params.sort === "string" ? params.sort : "";
  const products = (await listProducts()).filter((product) =>
    product.name.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")),
  );

  if (sort === "price-asc") products.sort((a, b) => a.priceVnd - b.priceVnd);
  if (sort === "price-desc") products.sort((a, b) => b.priceVnd - a.priceVnd);

  return (
    <>
      <form method="get" action="/products#tim-san-pham" className="ff-filters" id="tim-san-pham">
        <label>
          Tên sản phẩm
          <input name="q" type="search" defaultValue={query} placeholder="Ví dụ áo sơ mi" />
        </label>
        <label>
          Sắp xếp
          <select name="sort" defaultValue={sort}>
            <option value="">Mặc định</option>
            <option value="price-asc">Giá từ thấp đến cao</option>
            <option value="price-desc">Giá từ cao đến thấp</option>
          </select>
        </label>
        <button type="submit" className="ff-button">Áp dụng</button>
      </form>
      <p className="ff-results">{products.length} sản phẩm</p>
      {products.length ? (
        <div className="ff-grid">
          {products.map((product) => <ProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <div className="ff-empty">
          <p>Không tìm thấy sản phẩm phù hợp.</p>
          <Link className="ff-text-link" href="/products">Xem toàn bộ danh mục</Link>
        </div>
      )}
    </>
  );
}

export default function ProductsPage({ searchParams }: { searchParams: Filters }) {
  return (
    <Storefront active="products">
      <div className="ff-catalog-heading">
        <div className="ff-container">
          <p className="ff-kicker">Fashion Fit</p>
          <h1>Danh mục sản phẩm</h1>
        </div>
      </div>
      <section aria-label="Tìm và xem sản phẩm" className="ff-container ff-section">
        <Suspense fallback={<p>Đang tải danh mục…</p>}>
          <Catalog searchParams={searchParams} />
        </Suspense>
      </section>
    </Storefront>
  );
}
