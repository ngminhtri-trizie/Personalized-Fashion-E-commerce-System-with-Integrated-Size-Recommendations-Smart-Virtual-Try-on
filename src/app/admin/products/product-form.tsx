"use client";

import { useActionState } from "react";
import { addProduct } from "./actions";

const field = "w-full rounded border bg-white p-2";

export function ProductForm() {
  const [message, action, pending] = useActionState(addProduct, "");

  return (
    <form action={action} className="max-w-xl space-y-3">
      <label className="block">
        Tên sản phẩm
        <input className={field} name="name" required maxLength={120} />
      </label>
      <label className="block">
        Slug
        <input className={field} name="slug" placeholder="ao-so-mi-trang"
          required maxLength={70} />
      </label>
      <label className="block">
        Bộ sưu tập
        <input className={field} name="collection" required maxLength={100} />
      </label>
      <label className="block">
        Giá VND
        <input className={field} name="price" type="number" min={1} step={1} required />
      </label>
      <label className="block">
        Mô tả
        <textarea className={field} name="description" maxLength={1000} />
      </label>
      <label className="block">
        Biến thể, mỗi dòng một màu và size
        <textarea
          className={field}
          name="variants"
          rows={5}
          maxLength={4000}
          placeholder={"Kem|M|10|88|94\nĐen|L|5|94|100"}
          required
        />
      </label>

      <p>Mỗi dòng theo thứ tự màu, size, số lượng tồn, vòng ngực tối thiểu và tối đa (cm), cách nhau bằng dấu |.</p>

      <button
        className="rounded bg-[#414a34] px-4 py-2 text-white disabled:opacity-50"
        disabled={pending}
      >
        {pending ? "Đang lưu…" : "Thêm sản phẩm"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}