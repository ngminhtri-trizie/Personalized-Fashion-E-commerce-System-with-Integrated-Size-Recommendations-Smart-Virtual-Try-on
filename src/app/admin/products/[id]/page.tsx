import { Suspense } from "react";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";


async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  if (session.user.role !== "admin") redirect("/products");
}

async function saveProduct(id: number, form: FormData) {
  "use server";
  await requireAdmin();

  const name = String(form.get("name") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  const price = Number(form.get("price"));
  const isActive = form.has("isActive");
  const stockFields = form.getAll("variantId");

  if (!name || name.length > 120 || description.length > 1000 ||
      !Number.isInteger(price) || price < 1 || price > 2147483647) {
    redirect(`/admin/products/${id}?error=1`);
  }

  const client = await db.connect();
  let slug: string | undefined;
  try {
    await client.query("BEGIN");

    const { rows } = await client.query<{ slug: string }>(
      `UPDATE public.products SET name=$1, description=$2, price_vnd=$3, is_active=$4
       WHERE id=$5 RETURNING slug`,
      [name, description, price, isActive, id],
    );
    if (!rows.length) throw new Error("Sản phẩm không còn tồn tại.");
    slug = rows[0].slug;

    for (const raw of stockFields) {
      const variantId = Number(raw);
      const value = form.get(`stock_${variantId}`);
      if (!Number.isInteger(variantId) || variantId < 1 || variantId > 2147483647 ||
          typeof value !== "string" || !/^\d{1,6}$/.test(value)) {
        throw new Error("Tồn kho không hợp lệ.");
      }

      const updated = await client.query(
        `UPDATE public.product_variants SET stock_on_hand=$1
         WHERE id=$2 AND product_id=$3 AND reserved_qty <= $1`,
        [Number(value), variantId, id],
      );
      if (updated.rowCount !== 1) throw new Error("Biến thể sai hoặc tồn thấp hơn lượng đã giữ.");
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Không sửa được sản phẩm", error);
    slug = undefined;
  } finally {
    client.release();
  }

  if (!slug) redirect(`/admin/products/${id}?error=1`);

  revalidatePath("/");
  revalidatePath("/products");
  revalidatePath(`/products/${slug}`);
  revalidatePath("/admin/products");
  redirect(`/admin/products/${id}?saved=1`);
}

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string; error?: string }>;
};

async function EditProduct({ params, searchParams }: Props) {
  await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) notFound();

  const { rows: [product] } = await db.query<{
    name: string; description: string; price_vnd: number; is_active: boolean;
  }>("SELECT name,description,price_vnd,is_active FROM public.products WHERE id=$1", [id]);
  if (!product) notFound();

  const { rows: variants } = await db.query<{
    id: number; color: string; size: string; stock_on_hand: number; reserved_qty: number;
  }>(`SELECT id,color,size,stock_on_hand,reserved_qty
      FROM public.product_variants WHERE product_id=$1 ORDER BY id`, [id]);
  const status = await searchParams;

  return (
    <main className="mx-auto max-w-xl space-y-4 p-5">
      <Link className="underline" href="/admin/products">Quay lại quản trị sản phẩm</Link>
      <h1 className="text-2xl font-semibold">Sửa sản phẩm</h1>
      {status.saved === "1" && <p role="status">Đã lưu thay đổi.</p>}
      {status.error === "1" && <p role="alert">Không lưu được. Kiểm tra giá, tồn kho và quyền PostgreSQL.</p>}
      <form className="grid gap-3 [&_input]:border [&_textarea]:border"
        action={saveProduct.bind(null, id)}>
        <label>Tên <input name="name" defaultValue={product.name} required maxLength={120} /></label>
        <label>Mô tả <textarea name="description" defaultValue={product.description} maxLength={1000} /></label>
        <label>Giá VND <input name="price" type="number" min={1} required defaultValue={product.price_vnd} /></label>
        <label><input name="isActive" type="checkbox" defaultChecked={product.is_active} /> Đang bán</label>
        {variants.map((size) => (
          <label key={size.id}>
            <input type="hidden" name="variantId" value={size.id} />
            {size.color} · {size.size} · Tồn
            <input name={`stock_${size.id}`} type="number" min={size.reserved_qty}
              max={999999} defaultValue={size.stock_on_hand} required />
          </label>
        ))}
        <button className="rounded bg-[#414a34] p-2 text-white">Lưu thay đổi</button>
      </form>
    </main>
  );
}

export default function EditProductPage(props: Props) {
  return <Suspense fallback={<p>Đang tải sản phẩm…</p>}><EditProduct {...props} /></Suspense>;
}
