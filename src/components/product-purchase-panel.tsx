"use client";

import { useState } from "react";
import { VariantPicker, type Variant } from "@/features/cart/variant-picker";
import { VirtualTryOn } from "@/components/virtual-try-on";

type ProductPurchasePanelProps = {
  productId: number;
  productSlug: string;
  variants: Variant[];
};

export function ProductPurchasePanel({
  productId,
  productSlug,
  variants,
}: ProductPurchasePanelProps) {
  const [selectedVariantId, setSelectedVariantId] =
    useState<number | null>(null);

  const selectedVariant =
    variants.find(
      (variant) => variant.id === selectedVariantId,
    ) ?? null;

  return (
    <>
      <VariantPicker
        variants={variants}
        onVariantChange={setSelectedVariantId}
      />

      <VirtualTryOn
        productId={productId}
        productSlug={productSlug}
        variant={selectedVariant}
      />
    </>
  );
}