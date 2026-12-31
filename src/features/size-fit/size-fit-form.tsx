"use client";

import { useId, useState } from "react";
import type { FormEvent } from "react";
import { recommendSize, type SizeRange } from "./recommend-size";
import { trackEvent } from "@/features/marketing/track-event";
import styles from "./size-fit-form.module.css";

type SizeFitFormProps = {
  productId: number;
  ranges: SizeRange[];
  availableSizes: string[];
};

export function SizeFitForm({
  productId,
  ranges,
  availableSizes,
}: SizeFitFormProps) {
  const headingId = useId();
  const inputId = useId();
  const hintId = useId();

  const [sizeResult, setSizeResult] =
    useState<ReturnType<typeof recommendSize> | null>(null);

  const sizesInStock = new Set(availableSizes);

  if (!ranges.length) return null;

  function submitSize(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const measurement = new FormData(
      event.currentTarget,
    ).get("chestCm");

    const result = recommendSize(
      typeof measurement === "string" ? measurement : "",
      ranges,
    );

    setSizeResult(result);

    if (result.kind === "matched") {
      void trackEvent("size_recommendation_used", {
        product_id: productId,
      });
    }
  }

  return (
    <section
      className={styles.panel}
      aria-labelledby={headingId}
    >
      <h2 id={headingId}>Gợi ý size</h2>

      <p id={hintId}>
        Đo vòng ngực ở phần đầy nhất và nhập số đo theo centimet.
      </p>

      <form
        className={styles.form}
        onSubmit={submitSize}
        noValidate
      >
        <div className={styles.field}>
          <label htmlFor={inputId}>Vòng ngực (cm)</label>

          <input
            id={inputId}
            name="chestCm"
            type="text"
            inputMode="decimal"
            placeholder="Ví dụ 91"
            aria-describedby={hintId}
            aria-invalid={sizeResult?.kind === "invalid"}
            onChange={() => setSizeResult(null)}
          />
        </div>

        <button type="submit">
          Xem size phù hợp
        </button>
      </form>

      <div
        className={styles.result}
        aria-live="polite"
        aria-atomic="true"
      >
        {sizeResult?.kind === "invalid" && (
          <p>
            Nhập số đo lớn hơn 0 và không quá 300 cm,
            ví dụ 91 hoặc 91,5.
          </p>
        )}

        {sizeResult?.kind === "no-match" && (
          <p>
            Số đo này nằm ngoài các khoảng size của mẫu áo.
            Bạn có thể xem bảng size bên dưới.
          </p>
        )}

        {sizeResult?.kind === "matched" && (
          <>
            <p>
              <strong>
                {sizeResult.sizes.length === 1
                  ? "Size phù hợp"
                  : "Các size phù hợp"}
              </strong>
            </p>

            <ul>
              {sizeResult.sizes.map(
                ({ size, minCm, maxCm }) => (
                  <li key={size}>
                    <strong>Size {size}</strong>
                    <span>
                      {minCm}–{maxCm} cm ·{" "}
                      {sizesInStock.has(size)
                        ? "Còn hàng"
                        : "Hết hàng"}
                    </span>
                  </li>
                ),
              )}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}