
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";

import {
  ProductCard,
  Storefront,
} from "@/components/fashion-storefront";

import {
  getCatalogFilterOptions,
  searchProducts,
  type CatalogFilters,
} from "@/lib/catalog";

type Filters = Promise<
  Record<string, string | string[] | undefined>
>;

function readText(value: string | string[] | undefined) {
  return typeof value === "string"
    ? value.trim().slice(0, 120)
    : "";
}

function readPrice(value: string | string[] | undefined) {
  const text = readText(value);

  if (!/^\d{1,10}$/.test(text)) return null;

  const number = Number(text);

  return Number.isSafeInteger(number) &&
    number >= 0 &&
    number <= 2147483647
    ? number
    : null;
}

function genderLabel(value: string) {
  const labels: Record<string, string> = {
    male: "Nam",
    men: "Nam",
    nam: "Nam",
    female: "Nữ",
    women: "Nữ",
    nu: "Nữ",
    unisex: "Unisex",
  };

  return labels[value.toLowerCase()] ?? value;
}

function paginationUrl(
  filters: CatalogFilters,
  page: number,
) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(filters)) {
    if (key === "page" || key === "inStock") continue;

    if (value !== null && value !== "") {
      params.set(key, String(value));
    }
  }

  if (filters.inStock) {
    params.set("inStock", "1");
  }

  params.set("page", String(page));

  return `/products?${params.toString()}#tim-san-pham`;
}

async function Catalog({
  searchParams,
}: {
  searchParams: Filters;
}) {
  await connection();

  const params = await searchParams;

  const requestedPage = Number(
    readText(params.page),
  );

  const filters: CatalogFilters = {
    q: readText(params.q),
    collection: readText(params.collection),
    gender: readText(params.gender),
    size: readText(params.size),
    color: readText(params.color),
    minPrice: readPrice(params.minPrice),
    maxPrice: readPrice(params.maxPrice),
    inStock: readText(params.inStock) === "1",
    sort: readText(params.sort),
    page:
      Number.isSafeInteger(requestedPage) &&
      requestedPage > 0
        ? requestedPage
        : 1,
  };

  const options = await getCatalogFilterOptions();
  const result = await searchProducts(filters);

  const invalidRange =
    filters.minPrice !== null &&
    filters.maxPrice !== null &&
    filters.minPrice > filters.maxPrice;

  return (
    <>
      <form
        key={JSON.stringify(filters)}
        method="get"
        action="/products#tim-san-pham"
        className="ff-filters ff-advanced-filters"
        id="tim-san-pham"
      >

        <label>
          Tên sản phẩm
          <input
            name="q"
            type="search"
            maxLength={120}
            defaultValue={filters.q}
            placeholder="Ví dụ áo sơ mi"
          />
        </label>

        <label>
          Bộ sưu tập
          <select
            name="collection"
            defaultValue={filters.collection}
          >
            <option value="">Tất cả bộ sưu tập</option>

            {options.collections.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          Bảng size
          <select
            name="gender"
            defaultValue={filters.gender}
          >
            <option value="">Tất cả</option>

            {options.genders.map((gender) => (
              <option key={gender} value={gender}>
                {genderLabel(gender)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Kích thước
          <select
            name="size"
            defaultValue={filters.size}
          >
            <option value="">Tất cả kích thước</option>

            {options.sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <label>
          Màu sắc
          <select
            name="color"
            defaultValue={filters.color}
          >
            <option value="">Tất cả màu sắc</option>

            {options.colors.map((color) => (
              <option key={color} value={color}>
                {color}
              </option>
            ))}
          </select>
        </label>

        <label>
          Giá từ (VNĐ)
          <input
            name="minPrice"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            defaultValue={filters.minPrice ?? ""}
            placeholder="0"
          />
        </label>

        <label>
          Giá đến (VNĐ)
          <input
            name="maxPrice"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            defaultValue={filters.maxPrice ?? ""}
            placeholder="Không giới hạn"
          />
        </label>

        <label>
          Sắp xếp
          <select
            name="sort"
            defaultValue={filters.sort}
          >
            <option value="">Mặc định</option>
            <option value="newest">Mới nhất</option>
            <option value="price-asc">
              Giá thấp đến cao
            </option>
            <option value="price-desc">
              Giá cao đến thấp
            </option>
            <option value="name-asc">Tên A–Z</option>
            <option value="name-desc">Tên Z–A</option>
          </select>
        </label>

        <label className="ff-filter-check">
          <input
            type="checkbox"
            name="inStock"
            value="1"
            defaultChecked={filters.inStock}
          />
          Chỉ hiển thị sản phẩm còn hàng
        </label>

        <div className="ff-filter-actions">

          <button type="submit" className="ff-button">
            Áp dụng bộ lọc
          </button>

          <Link
            href="/products#tim-san-pham"
            className="ff-filter-reset"
          >
            Xóa bộ lọc
          </Link>

        </div>

      </form>

      {invalidRange && (
        <p role="alert" className="text-red-700">
          Giá tối thiểu không được lớn hơn giá tối đa.
        </p>
      )}

      <div className="ff-results-bar">

        <p className="ff-results">
          Tìm thấy {result.total} sản phẩm
        </p>

        <span>
          Trang {result.page}/{result.totalPages}
        </span>

      </div>

      {result.products.length > 0 ? (

        <div className="ff-grid">

          {result.products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
            />
          ))}

        </div>

      ) : (

        <div className="ff-empty">

          <p>Không tìm thấy sản phẩm phù hợp.</p>

          <Link
            className="ff-text-link"
            href="/products"
          >
            Xem toàn bộ danh mục
          </Link>

        </div>

      )}

      {result.totalPages > 1 && (

        <nav
          className="ff-pagination"
          aria-label="Phân trang sản phẩm"
        >

          {result.page > 1 && (
            <Link
              href={paginationUrl(filters, result.page - 1)}
            >
              ← Trang trước
            </Link>
          )}

          <span>
            {result.page}/{result.totalPages}
          </span>

          {result.page < result.totalPages && (
            <Link
              href={paginationUrl(filters, result.page + 1)}
            >
              Trang sau →
            </Link>
          )}

        </nav>

      )}

    </>
  );
}

export default function ProductsPage({
  searchParams,
}: {
  searchParams: Filters;
}) {
  return (
    <Storefront active="products">

      <div className="ff-catalog-heading">
        <div className="ff-container">

          <p className="ff-kicker">Fashion Fit</p>

          <h1>Danh mục sản phẩm</h1>

        </div>
      </div>

      <section
        aria-label="Tìm và xem sản phẩm"
        className="ff-container ff-section"
      >

        <Suspense fallback={<p>Đang tải danh mục…</p>}>
          <Catalog searchParams={searchParams} />
        </Suspense>

      </section>

    </Storefront>
  );
}
