"use client";

import Image from "next/image";
import { useState } from "react";

type ProductImageProps = {
  slug: string;
  name: string;
  priority?: boolean;
};

export function ProductImage({
  slug,
  name,
  priority = false,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="ff-product-image">
      {!failed ? (
        <Image
          unoptimized
          src={`/api/product-images/${encodeURIComponent(slug)}`}
          alt={name}
          fill
          preload={priority}
          sizes="(max-width: 680px) 100vw, (max-width: 1000px) 55vw, 480px"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="ff-photo-placeholder">
          Ảnh sản phẩm đang cập nhật
        </div>
      )}
    </div>
  );
}