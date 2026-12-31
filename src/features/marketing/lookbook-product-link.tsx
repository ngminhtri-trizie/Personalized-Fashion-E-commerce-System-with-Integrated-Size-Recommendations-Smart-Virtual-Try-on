"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackEvent } from "./track-event";

type Props = {
  slug: string;
  className?: string;
  children: ReactNode;
};

export function LookbookProductLink({
  slug,
  className,
  children,
}: Props) {
  return (
    <Link
      href={`/products/${slug}`}
      className={className}
      onClick={() => {
        void trackEvent("lookbook_product_click", {
          product_slug: slug,
        });
      }}
    >
      {children}
    </Link>
  );
}