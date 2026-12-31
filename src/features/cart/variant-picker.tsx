"use client";

import Link from "next/link";
import { useState } from "react";
import { addCartItem } from "./cart-storage";
import { trackEvent } from "@/features/marketing/track-event";

export type Variant = {
  id: number;
  color: string;
  size: string;
  availableStock: number;
};

export function VariantPicker({
  variants,
  onVariantChange,
}: {
  variants: Variant[];
  onVariantChange?: (variantId: number) => void;
}) {
  const [message, setMessage] = useState("");
  const [added, setAdded] = useState(false);

  const hasStock = variants.some(
    (variant) => variant.availableStock > 0,
  );

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();

        const variantId = Number(
          new FormData(event.currentTarget).get("variantId"),
        );

        try {
          if (addCartItem(variantId)) {
            setAdded(true);
            setMessage("Đã thêm áo vào giỏ.");

            void trackEvent("add_to_cart", {
              variant_id: variantId,
            });
          } else {
            setAdded(false);
            setMessage("Giỏ đã đạt giới hạn số lượng.");
          }
        } catch {
          setAdded(false);
          setMessage("Không lưu được giỏ trong trình duyệt.");
        }
      }}
    >
      <fieldset className="ff-options">
        <legend>Màu và size</legend>

        {!variants.length && (
          <p>Các lựa chọn đang được cập nhật.</p>
        )}

        {variants.map((variant) => (
          <label className="ff-variant" key={variant.id}>
            <input
              type="radio"
              name="variantId"
              value={variant.id}
              disabled={variant.availableStock === 0}
              required={hasStock}
              onChange={() => {
                onVariantChange?.(variant.id);
              }}
            />

            <span>
              {variant.color} · Size {variant.size}
            </span>

            <small>
              {variant.availableStock
                ? `Còn ${variant.availableStock} áo`
                : "Hết hàng"}
            </small>
          </label>
        ))}
      </fieldset>

      {hasStock && (
        <button className="ff-button" type="submit">
          Thêm vào giỏ
        </button>
      )}

      <p role="status">{message}</p>

      {added && (
        <Link href="/cart" className="ff-text-link">
          Xem giỏ hàng
        </Link>
      )}
    </form>
  );
}