import "./lookbook.css";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Storefront,
  ProductPhoto,
} from "@/components/fashion-storefront";
import { LookbookProductLink } from "@/features/marketing/lookbook-product-link";

export const metadata: Metadata = {
  title: "Lookbook Công sở thanh lịch | Fashion Fit",
  description:
    "Khám phá phong cách thời trang công sở thanh lịch với áo sơ mi linen và áo thun cotton tại Fashion Fit.",
};

const looks = [
  {
    slug: "ao-so-mi-linen",
    name: "Áo sơ mi linen",
    title: "Thanh lịch nơi công sở",
    description:
      "Phối áo sơ mi linen cùng quần âu và phụ kiện tối giản để tạo vẻ ngoài chỉn chu trong ngày làm việc.",
  },
  {
    slug: "ao-thun-cotton",
    name: "Áo thun cotton",
    title: "Năng động mỗi ngày",
    description:
      "Kết hợp áo thun cotton với quần chinos hoặc áo khoác blazer cho phong cách công sở trẻ trung.",
  },
];

export default function LookbookPage() {
  return (
    <Storefront active="lookbook">
      <div className="ff-container">
        <section className="ff-hero">
          <div className="ff-hero-copy">
            <p className="ff-kicker">Fashion Fit Lookbook</p>

            <h1>
              Công sở <em>thanh lịch.</em>
            </h1>

            <p className="ff-lead">
              Khám phá những cách phối đồ tối giản,
              tinh tế và phù hợp với phong cách riêng
              của bạn trong mỗi ngày làm việc.
            </p>

            <div className="ff-actions">
              <a href="#bo-suu-tap" className="ff-button">
                Khám phá bộ sưu tập
              </a>

              <Link href="/products" className="ff-text-link">
                Xem tất cả sản phẩm
              </Link>
            </div>
          </div>

          <div className="ff-hero-image">
            <Image
              src="/fashion-fit/editorial-linen.webp"
              alt="Bộ sưu tập thời trang công sở Fashion Fit"
              fill
              preload
              unoptimized
              sizes="(max-width: 680px) 100vw, 60vw"
            />
          </div>
        </section>

        <section id="bo-suu-tap" className="ff-section">
          <div className="ff-section-head">
            <div>
              <p className="ff-kicker">Cảm hứng phối đồ</p>
              <h2>Phong cách dành cho bạn</h2>
            </div>
          </div>

          <div className="ff-grid ff-lookbook-grid">
            {looks.map((look) => (
              <article
                key={look.slug}
                className="ff-lookbook-card"
              >
                <LookbookProductLink
                  slug={look.slug}
                  className="ff-card-link"
                >
                  <ProductPhoto
                    slug={look.slug}
                    name={look.name}
                  />
                </LookbookProductLink>

                <div className="ff-lookbook-copy">
                  <p className="ff-kicker">{look.name}</p>

                  <h3>{look.title}</h3>

                  <p>{look.description}</p>

                  <LookbookProductLink
                    slug={look.slug}
                    className="ff-button"
                  >
                    Xem sản phẩm
                  </LookbookProductLink>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </Storefront>
  );
}