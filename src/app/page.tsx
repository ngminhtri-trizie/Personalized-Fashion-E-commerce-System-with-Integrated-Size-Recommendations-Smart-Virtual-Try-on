import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ProductCard, Storefront } from "@/components/fashion-storefront";
import { listProducts } from "@/lib/catalog";

export const metadata = { title: "Fashion Fit — Thời trang vừa vặn" };

async function FeaturedProducts() {
  await connection();
  const items = (await listProducts()).slice(0, 3);

  if (!items.length) return <p>Danh mục đang được cập nhật.</p>;
  return (
    <div className="ff-grid">
      {items.map((product) => <ProductCard key={product.id} product={product} />)}
    </div>
  );
}

export default function HomePage() {
  return (
    <Storefront active="home">
      <section className="ff-container ff-hero">
        <div className="ff-hero-copy">
          <p className="ff-kicker">Bộ sưu tập linen</p>
          <h1>Mặc đẹp.<br /><em>Vừa vặn.</em></h1>
          <p className="ff-lead">Những thiết kế dễ mặc cho mỗi ngày. Khám phá chất liệu linen và tìm size phù hợp với số đo của bạn.</p>
          <div className="ff-actions">
            <Link href="/products" className="ff-button">Khám phá sản phẩm</Link>
            <Link href="#chon-size" className="ff-text-link">Cách chọn size</Link>
          </div>
        </div>
        <div className="ff-hero-image">
          <Image unoptimized preload src="/fashion-fit/editorial-linen.webp"
            alt="Người mẫu mặc áo sơ mi linen màu kem trong sân nắng" fill
            sizes="(max-width: 760px) 100vw, 56vw" />
        </div>
      </section>

      <section className="ff-container ff-section" aria-labelledby="featured">
        <div className="ff-section-head">
          <div><p className="ff-kicker">Danh mục</p><h2 id="featured">Mẫu áo nổi bật</h2></div>
          <Link className="ff-text-link" href="/products">Xem tất cả</Link>
        </div>
        <Suspense fallback={<p>Đang tải sản phẩm…</p>}><FeaturedProducts /></Suspense>
      </section>

      <section id="chon-size" className="ff-container ff-section ff-size-info" aria-labelledby="fit-guide">
        <div><p className="ff-kicker">Hướng dẫn chọn size</p><h2 id="fit-guide">Bắt đầu từ số đo của bạn</h2></div>
        <div>
          <p>Đo vòng ngực ở phần đầy nhất và đối chiếu bảng size ngay trong trang chi tiết. Mỗi mẫu áo có thông số riêng.</p>
          <Link className="ff-text-link" href="/products">Xem bảng size theo sản phẩm</Link>
        </div>
      </section>
    </Storefront>
  );
}
