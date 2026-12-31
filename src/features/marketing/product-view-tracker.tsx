"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { captureVisit } from "./visit";
import { trackEvent } from "./track-event";

type Props = {
  productId: number;
};

export function ProductViewTracker({ productId }: Props) {
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const lastView = useRef<string | null>(null);

  useEffect(() => {
    const visit = captureVisit(search);

    if (!visit) return;

    const viewKey = `${visit.visit_id}:${productId}`;

    if (lastView.current === viewKey) return;

    lastView.current = viewKey;

    void trackEvent("product_view", {
      product_id: productId,
    });
  }, [productId, search]);

  return null;
}