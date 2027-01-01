"use client";

import { useActionState } from "react";
import { addProduct } from "./actions";
import { SizeVariantEditor } from "@/components/size-variant-editor";

const field =
  "mt-2 w-full rounded-lg border border-gray-300 bg-white p-3";

export function ProductForm() {
  const [message, action, pending] = useActionState(addProduct, "");

  return (
    <form action={action} className="w-full space-y-6">

      <section className="space-y-4 rounded-xl border p-5">

        <h2 className="text-xl font-semibold">
          Thông tin sản phẩm
        </h2>

        <div className="grid gap-4 md:grid-cols-2">

          <label className="block font-medium">
            Tên sản phẩm
            <input
              className={field}
              name="name"
              placeholder="Áo thun Cotton Premium"
              required
              maxLength={120}
            />
          </label>

          <label className="block font-medium">
            Slug
            <input
              className={field}
              name="slug"
              placeholder="ao-thun-cotton-premium"
              pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
              required
              maxLength={70}
            />

            <span className="mt-1 block text-sm font-normal text-gray-500">
              Viết thường, không dấu, cách nhau bằng dấu gạch ngang.
            </span>
          </label>

          <label className="block font-medium">
            Bộ sưu tập
            <input
              className={field}
              name="collection"
              placeholder="Áo thun"
              required
              maxLength={100}
            />
          </label>

          <label className="block font-medium">
            Giá bán (VNĐ)
            <input
              className={field}
              name="price"
              type="number"
              placeholder="299000"
              min={1}
              max={2147483647}
              step={1}
              required
            />
          </label>

        </div>

        <label className="block font-medium">
          Mô tả sản phẩm
          <textarea
            className={field}
            name="description"
            placeholder="Nhập chất liệu, kiểu dáng và đặc điểm sản phẩm..."
            rows={4}
            maxLength={1000}
          />
        </label>

        <label className="block font-medium">
          Hình ảnh sản phẩm

          <input
            className="mt-2 w-full rounded-lg border border-dashed border-gray-400 bg-gray-50 p-5"
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
          />

          <span className="mt-2 block text-sm font-normal text-gray-500">
            Hỗ trợ JPG, PNG, WEBP. Dung lượng tối đa 2 MB.
          </span>
        </label>

      </section>

      <SizeVariantEditor />

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-[#414a34] px-6 py-4 font-semibold text-white transition-colors hover:bg-[#303826] disabled:opacity-50"
      >
        {pending ? "Đang lưu sản phẩm…" : "Thêm sản phẩm"}
      </button>

      {message && (
        <p
          role="status"
          className={`rounded-lg border p-4 ${
            message.startsWith("Đã thêm sản phẩm")
              ? "border-green-300 bg-green-50 text-green-700"
              : "border-red-300 bg-red-50 text-red-700"
          }`}
        >
          {message}
        </p>
      )}

    </form>
  );
}