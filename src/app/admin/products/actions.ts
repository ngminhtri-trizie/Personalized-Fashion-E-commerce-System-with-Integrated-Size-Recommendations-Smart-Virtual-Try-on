"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export async function addProduct(
  _previous: string,
  form: FormData,
): Promise<string> {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session?.user.role !== "admin") {
    return "Bạn chưa có quyền quản trị.";
  }

  const text = (key: string) => String(form.get(key) ?? "").trim();
  const name = text("name");
  const slug = text("slug");
  const description = text("description");
  const collection = text("collection");
  const price = Number(text("price"));
  const variantText = text("variants");

  if (
    !name || name.length > 120 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 70 ||
    !collection || collection.length > 100 ||
    description.length > 1000 ||
    !Number.isInteger(price) || price < 1 || price > 2147483647 ||
    !variantText || variantText.length > 4000
  ) {
    return "Kiểm tra tên, slug, bộ sưu tập, giá hoặc danh sách biến thể.";
  }

  const rows = variantText.split(/\r?\n/).filter((row) => row.trim());
  if (rows.length > 30) return "Tối đa 30 biến thể mỗi sản phẩm.";

  const variants: { color: string; size: string; stock: number }[] = [];
  const ranges = new Map<string, [number, number]>();
  const keys = new Set<string>();

  for (const line of rows) {
    const parts = line.split("|").map((part) => part.trim());
    const [color, rawSize, stock, min, max] = parts;
    const size = rawSize?.toUpperCase();

    if (
      parts.length !== 5 ||
      !color || color.length > 40 || !size || size.length > 10 ||
      !/^\d{1,6}$/.test(stock) ||
      !/^\d{1,3}(?:\.\d)?$/.test(min) ||
      !/^\d{1,3}(?:\.\d)?$/.test(max) ||
      Number(min) <= 0 || Number(max) <= Number(min) || Number(max) > 300
    ) {
      return "Mỗi dòng cần đúng dạng Màu|Size|Tồn|Vòng ngực tối thiểu|Vòng ngực tối đa.";
    }

    const key = JSON.stringify([color.toLowerCase(), size]);
    if (keys.has(key)) return "Có màu và size bị lặp.";
    keys.add(key);

    const old = ranges.get(size);
    if (old && (old[0] !== Number(min) || old[1] !== Number(max))) {
      return "Cùng một size cần dùng cùng khoảng vòng ngực cho mọi màu.";
    }

    ranges.set(size, [Number(min), Number(max)]);
    variants.push({ color, size, stock: Number(stock) });
  }

  const connection = await db.connect();

  try {
    await connection.query("BEGIN");

    const { rows: [product] } = await connection.query<{ id: number }>(
      `INSERT INTO public.products
         (name, slug, description, collection, price_vnd)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [name, slug, description, collection, price],
    );

    for (const [index, item] of variants.entries()) {
      await connection.query(
        `INSERT INTO public.product_variants
           (product_id, sku, color, size, stock_on_hand)
         VALUES ($1, $2, $3, $4, $5)`,
        [product.id, `ADMIN-${product.id}-${index + 1}`, item.color, item.size, item.stock],
      );
    }

    for (const [size, [min, max]] of ranges) {
      await connection.query(
        `INSERT INTO public.size_charts
           (product_id, size, chest_min_cm, chest_max_cm)
         VALUES ($1, $2, $3, $4)`,
        [product.id, size, min, max],
      );
    }

    await connection.query("COMMIT");
  } catch (error) {
    await connection.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505") {
      return "Slug hoặc biến thể đã tồn tại.";
    }
    console.error("Không tạo được sản phẩm", error);
    return "Không lưu được sản phẩm. Kiểm tra quyền PostgreSQL và Terminal.";
  } finally {
    connection.release();
  }

  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath("/admin/products");

  return `Đã thêm sản phẩm: ${name}.`;
}