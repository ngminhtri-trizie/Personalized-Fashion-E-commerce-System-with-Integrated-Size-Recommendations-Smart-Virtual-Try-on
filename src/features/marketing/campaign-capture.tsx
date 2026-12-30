"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { captureVisit } from "./visit";

export function CampaignCapture() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    const isStorefront =
      pathname === "/" ||
      pathname === "/lookbook" ||
      pathname === "/products" ||
      pathname.startsWith("/products/") ||
      pathname === "/cart" ||
      pathname === "/login" ||
      pathname === "/payment/result";

    if (isStorefront) {
      captureVisit(search);
    }
  }, [pathname, search]);

  return null;
}