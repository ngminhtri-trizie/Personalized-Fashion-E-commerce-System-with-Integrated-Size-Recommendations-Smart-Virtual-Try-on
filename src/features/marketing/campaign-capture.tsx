"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { captureVisit } from "./visit";
import { trackEvent } from "./track-event";

export function CampaignCapture() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const lastPage = useRef<string | null>(null);

  useEffect(() => {
    const isStorefront =
      pathname === "/" ||
      pathname === "/lookbook" ||
      pathname === "/products" ||
      pathname.startsWith("/products/") ||
      pathname === "/cart" ||
      pathname === "/login" ||
      pathname === "/payment/result";

    if (!isStorefront) {
      lastPage.current = null;
      return;
    }

    const visit = captureVisit(search);

    if (!visit) return;

    const pageKey = `${visit.visit_id}:${pathname}`;

    if (lastPage.current === pageKey) return;

    lastPage.current = pageKey;

    void trackEvent("page_view");
  }, [pathname, search]);

  return null;
}