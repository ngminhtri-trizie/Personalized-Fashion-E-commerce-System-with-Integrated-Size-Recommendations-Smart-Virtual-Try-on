import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { auth } from "@/lib/auth";
import { fashionPhoto, formatFashionPrice } from "@/lib/fashion-storefront";
import "./fashion-storefront.css";
import { SignOutButton } from "@/components/account-controls";
import { Sign } from "crypto";
type ProductSummary = {
  id: number;
  slug: string;
  name: string;
  priceVnd: number;
};

async function AdminProductLink() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session?.user.role !== "admin") return null;

  return (
    <Link href="/admin/products" className="ff-search-link ff-admin-link">
      Thêm sản phẩm
    </Link>
  );
}

export function Storefront({
  children,
  active,
}: {
  children: ReactNode;
  active: "home" | "products" | "cart" | "lookbook";
}) {
  return (
    <div className="ff-shell">
      <header className="ff-header">
        <div className="ff-container ff-header-inner">
          <Link
            href="/"
            className="ff-logo"
            aria-label="Fashion Fit, trang chủ"
          >
            Fashion<span>Fit</span><b>.</b>
          </Link>

          <nav className="ff-nav" aria-label="Điều hướng chính">
            <Link
              href="/"
              aria-current={active === "home" ? "page" : undefined}
            >
              Trang chủ
            </Link>

            <Link
              href="/products"
              aria-current={active === "products" ? "page" : undefined}
            >
              Sản phẩm
            </Link>

            <Link
              href="/lookbook"
              aria-current={active === "lookbook" ? "page" : undefined}
            >
              Lookbook
            </Link>

            <Link href="/#chon-size">Chọn size</Link>
          </nav>

          <div className="ff-header-actions">
            <Suspense fallback={null}>
              <AdminProductLink />
            </Suspense>

            <Link
              href="/cart"
              className="ff-search-link"
              aria-current={active === "cart" ? "page" : undefined}
            >
              Giỏ hàng
            </Link>

            <SignOutButton />
          </div>
        </div>
      </header>

      <main>{children}</main>

      <footer className="ff-footer">
        <div className="ff-container ff-footer-inner">
          <Link href="/" className="ff-logo">
            Fashion<span>Fit</span><b>.</b>
          </Link>

          <Link href="/products">Danh mục sản phẩm</Link>
          <Link href="/#chon-size">Hướng dẫn chọn size</Link>
        </div>
      </footer>
    </div>
  );
}

export function ProductPhoto({
  slug,
  name,
  priority = false,
}: {
  slug: string;
  name: string;
  priority?: boolean;
}) {
  const photo = fashionPhoto(slug);

  return (
    <div className="ff-product-image">
      {photo ? (
        <Image
          unoptimized
          src={photo}
          alt={name}
          fill
          preload={priority}
          sizes="(max-width: 680px) 100vw, (max-width: 1000px) 55vw, 480px"
        />
      ) : (
        <div className="ff-photo-placeholder">
          Ảnh sản phẩm đang cập nhật
        </div>
      )}
    </div>
  );
}

export function ProductCard({ product }: { product: ProductSummary }) {
  return (
    <article className="ff-product-card">
      <Link href={`/products/${product.slug}`} className="ff-card-link">
        <ProductPhoto slug={product.slug} name={product.name} />

        <div className="ff-card-meta">
          <h2>{product.name}</h2>
          <p>{formatFashionPrice(product.priceVnd)}</p>
        </div>

        <span className="ff-card-action">Xem sản phẩm</span>
      </Link>
    </article>
  );
}