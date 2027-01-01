
import { db } from "@/lib/db";

type CatalogProduct = {
  id: number;
  slug: string;
  name: string;
  priceVnd: number;
};

export type CatalogFilters = {
  q: string;
  collection: string;
  gender: string;
  size: string;
  color: string;
  minPrice: number | null;
  maxPrice: number | null;
  inStock: boolean;
  sort: string;
  page: number;
};

// Xác định quan hệ giữa bảng size
// và bảng biến thể sản phẩm.
async function getSizeChartRelation() {
  const { rows } = await db.query<{
    column_name: string;
  }>(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'size_charts'
  `);

  const columns = new Set(
    rows.map((row) => row.column_name),
  );

  if (!columns.has("fit_gender")) {
    return null;
  }

  // Trường hợp bảng size liên kết với biến thể.
  if (columns.has("variant_id")) {
    return "sc.variant_id = v.id";
  }

  // Trường hợp bảng size liên kết với sản phẩm.
  if (columns.has("product_id")) {

    if (columns.has("size")) {
      return `
        sc.product_id = v.product_id
        AND TRIM(sc.size) = TRIM(v.size)
      `;
    }

    if (columns.has("size_label")) {
      return `
        sc.product_id = v.product_id
        AND TRIM(sc.size_label) = TRIM(v.size)
      `;
    }

    if (columns.has("size_code")) {
      return `
        sc.product_id = v.product_id
        AND TRIM(sc.size_code) = TRIM(v.size)
      `;
    }

    return "sc.product_id = v.product_id";
  }

  return null;
}

// Giữ nguyên hàm cũ cho trang chủ và Admin.
export async function listProducts() {
  const { rows } = await db.query<CatalogProduct>(`
    SELECT
      id,
      slug,
      name,
      price_vnd AS "priceVnd"
    FROM public.products
    WHERE is_active = true
    ORDER BY id
  `);

  return rows;
}

// Lấy các lựa chọn bộ lọc trong PostgreSQL.
export async function getCatalogFilterOptions() {
  const relation = await getSizeChartRelation();

  const genderOptions = relation
    ? `
      ARRAY(
        SELECT DISTINCT TRIM(sc.fit_gender)
        FROM public.size_charts sc
        JOIN public.product_variants v
          ON ${relation}
        JOIN public.products p
          ON p.id = v.product_id
        WHERE p.is_active = true
          AND sc.fit_gender IS NOT NULL
          AND TRIM(sc.fit_gender) <> ''
        ORDER BY TRIM(sc.fit_gender)
      )
    `
    : "ARRAY[]::text[]";

  const {
    rows: [options],
  } = await db.query<{
    collections: string[];
    genders: string[];
    sizes: string[];
    colors: string[];
  }>(`
    SELECT

      ARRAY(
        SELECT DISTINCT TRIM(collection)
        FROM public.products
        WHERE is_active = true
          AND TRIM(collection) <> ''
        ORDER BY TRIM(collection)
      ) AS collections,

      ${genderOptions} AS genders,

      ARRAY(
        SELECT DISTINCT TRIM(v.size)
        FROM public.product_variants v
        JOIN public.products p
          ON p.id = v.product_id
        WHERE p.is_active = true
          AND TRIM(v.size) <> ''
        ORDER BY TRIM(v.size)
      ) AS sizes,

      ARRAY(
        SELECT DISTINCT TRIM(v.color)
        FROM public.product_variants v
        JOIN public.products p
          ON p.id = v.product_id
        WHERE p.is_active = true
          AND TRIM(v.color) <> ''
        ORDER BY TRIM(v.color)
      ) AS colors
  `);

  const sizeOrder = [
    "XXS",
    "XS",
    "S",
    "M",
    "L",
    "XL",
    "XXL",
    "2XL",
    "3XL",
    "4XL",
    "5XL",
  ];

  const rank = (size: string) => {
    const position = sizeOrder.indexOf(
      size.toUpperCase(),
    );

    return position === -1
      ? 999
      : position;
  };

  options.sizes.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.localeCompare(b, "vi"),
  );

  return options;
}

// Tìm kiếm và lọc sản phẩm.
export async function searchProducts(
  filters: CatalogFilters,
) {
  const conditions: string[] = [
    "p.is_active = true",
  ];

  const values: (string | number)[] = [];

  function bind(value: string | number) {
    values.push(value);

    return `$${values.length}`;
  }

  // Tìm kiếm theo tên.
  if (filters.q) {
    const param = bind(filters.q);

    conditions.push(`
      STRPOS(
        LOWER(p.name),
        LOWER(${param})
      ) > 0
    `);
  }

  // Lọc theo bộ sưu tập.
  if (filters.collection) {
    conditions.push(
      `TRIM(p.collection) =
       ${bind(filters.collection)}`,
    );
  }

  // Lọc theo giá tối thiểu.
  if (filters.minPrice !== null) {
    conditions.push(
      `p.price_vnd >= ${bind(filters.minPrice)}`,
    );
  }

  // Lọc theo giá tối đa.
  if (filters.maxPrice !== null) {
    conditions.push(
      `p.price_vnd <= ${bind(filters.maxPrice)}`,
    );
  }

  const variantConditions: string[] = [
    "v.product_id = p.id",
  ];

  // Lọc kích thước.
  if (filters.size) {
    variantConditions.push(
      `TRIM(v.size) = ${bind(filters.size)}`,
    );
  }

  // Lọc màu sắc.
  if (filters.color) {
    variantConditions.push(
      `TRIM(v.color) = ${bind(filters.color)}`,
    );
  }

  // Lọc sản phẩm còn hàng.
  if (filters.inStock) {
    variantConditions.push(
      "v.stock_on_hand - v.reserved_qty > 0",
    );
  }

  // Lọc theo bảng size nam hoặc nữ.
  if (filters.gender) {
    const relation =
      await getSizeChartRelation();

    if (relation) {
      variantConditions.push(`
        EXISTS (
          SELECT 1
          FROM public.size_charts sc
          WHERE ${relation}
            AND TRIM(sc.fit_gender) =
                ${bind(filters.gender)}
        )
      `);
    } else {
      // Không sử dụng quan hệ bảng chưa xác định.
      conditions.push("FALSE");
    }
  }

  // Kết hợp các điều kiện trên cùng biến thể.
  if (
    filters.size ||
    filters.color ||
    filters.gender ||
    filters.inStock
  ) {
    conditions.push(`
      EXISTS (
        SELECT 1
        FROM public.product_variants v
        WHERE ${variantConditions.join(" AND ")}
      )
    `);
  }

  const where = conditions.join(" AND ");

  // Sắp xếp theo các lựa chọn được hỗ trợ.
  let orderBy = "p.id ASC";

  switch (filters.sort) {
    case "newest":
      orderBy = "p.id DESC";
      break;

    case "price-asc":
      orderBy = "p.price_vnd ASC, p.id ASC";
      break;

    case "price-desc":
      orderBy = "p.price_vnd DESC, p.id ASC";
      break;

    case "name-asc":
      orderBy = "p.name ASC, p.id ASC";
      break;

    case "name-desc":
      orderBy = "p.name DESC, p.id ASC";
      break;

    default:
      orderBy = "p.id ASC";
  }

  // Đếm số lượng sản phẩm phù hợp.
  const {
    rows: [count],
  } = await db.query<{
    total: string;
  }>(
    `SELECT COUNT(*) AS total
     FROM public.products p
     WHERE ${where}`,
    values,
  );

  const total = Number(count.total);

  // Phân trang: 12 sản phẩm mỗi trang.
  const pageSize = 12;

  const totalPages = Math.max(
    1,
    Math.ceil(total / pageSize),
  );

  const requestedPage =
    Number.isSafeInteger(filters.page)
      ? filters.page
      : 1;

  const page = Math.min(
    Math.max(requestedPage, 1),
    totalPages,
  );

  const offset = (page - 1) * pageSize;

  // Lấy danh sách sản phẩm.
  const { rows: products } =
    await db.query<CatalogProduct>(
      `SELECT
         p.id,
         p.slug,
         p.name,
         p.price_vnd AS "priceVnd"
       FROM public.products p
       WHERE ${where}
       ORDER BY ${orderBy}
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [
        ...values,
        pageSize,
        offset,
      ],
    );

  return {
    products,
    total,
    page,
    pageSize,
    totalPages,
  };
}
