"use client";

import Link from "next/link";
import { useRef, useState } from "react";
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

  const busy = useRef(false);
  const [adding, setAdding] = useState(false);

  const hasStock = variants.some(
    (variant) => variant.availableStock > 0,
  );

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy.current) return;
        const variantId = Number(new FormData(event.currentTarget).get("variantId"));
        busy.current = true;
        setAdding(true);
        setMessage("");
        try {
          await addCartItem(variantId);
          setAdded(true);
          setMessage("Đã thêm sản phẩm vào giỏ.");
          void trackEvent("add_to_cart", { variant_id: variantId });
        } catch (error) {
          setAdded(false);
          setMessage(error instanceof Error ? error.message : "Không lưu được giỏ hàng.");
        } finally {
          busy.current = false;
          setAdding(false);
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
              disabled={adding || variant.availableStock === 0}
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
        <button className="ff-button" type="submit" disabled={adding}>
          {adding ? "Đang thêm…" : "Thêm vào giỏ"}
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
