import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductPurchasePanel } from "@/components/product-purchase-panel";
import { ProductPhoto, Storefront } from "@/components/fashion-storefront";
import { SizeFitForm } from "@/features/size-fit/size-fit-form";
import { ProductViewTracker } from "@/features/marketing/product-view-tracker";
import { formatFashionPrice, readFashionProduct } from "@/lib/fashion-storefront";

type Params = Promise<{ slug: string }>;

async function ProductDetail({ params }: { params: Params }) {
  await connection();

  const { slug } = await params;
  const product = await readFashionProduct(slug);

  if (!product) notFound();

  return (
    <article className="ff-detail">
      <ProductViewTracker productId={product.id} />

      <ProductPhoto
        slug={product.slug}
        name={product.name}
        priority
      />

      <div className="ff-detail-copy">
        <p className="ff-kicker">{product.collection}</p>

        <h1>{product.name}</h1>

        <p className="ff-detail-price">
          {formatFashionPrice(product.priceVnd)}
        </p>

        {product.description && (
          <p className="ff-lead">{product.description}</p>
        )}

        <SizeFitForm
          productId={product.id}
          ranges={product.sizes}
          availableSizes={product.variants
            .filter((variant) => variant.availableStock > 0)
            .map((variant) => variant.size)}
        />

        <ProductPurchasePanel
          key={product.id}
          productId={product.id}
          productSlug={product.slug}
          variants={product.variants}
        />

        {product.sizes.length > 0 && (
          <details className="ff-size-table">
            <summary>Bảng size sản phẩm</summary>

            <table>
              <thead>
                <tr>
                  <th scope="col">Size</th>
                  <th scope="col">Vòng ngực (cm)</th>
                </tr>
              </thead>

              <tbody>
                {product.sizes.map((size) => (
                  <tr key={size.size}>
                    <th scope="row">{size.size}</th>
                    <td>
                      {size.minCm}–{size.maxCm}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
      </div>
    </article>
  );
}

export default function ProductPage({ params }: { params: Params }) {
  return (
    <Storefront active="products">
      <div className="ff-container ff-detail-page">
        <Link href="/products" className="ff-text-link">
          Danh mục sản phẩm
        </Link>

        <Suspense fallback={<p>Đang tải sản phẩm…</p>}>
          <ProductDetail params={params} />
        </Suspense>
      </div>
    </Storefront>
  );
}