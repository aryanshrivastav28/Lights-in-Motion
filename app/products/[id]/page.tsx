import React from "react";
import { notFound } from "next/navigation";
import { PRODUCT_CATALOG } from "@/lib/data/product-catalog";
import { getAllMergedProducts, getMergedProduct, resolveCanonicalId } from "@/lib/data/custom-catalog-store";
import { getProductReviewsAsync } from "@/lib/data/reviews-store";
import { ProductDetailView } from "@/components/product/ProductDetailView";
import { buildProductJsonLd, buildProductMetadata } from "@/lib/seo/metadata";
import type { Metadata } from "next";

export const revalidate = 3600;

export async function generateStaticParams() {
  const seen = new Set<string>();
  const params: Array<{ id: string }> = [];
  for (const [key, p] of Object.entries(PRODUCT_CATALOG)) {
    for (const candidate of [key, p.id, p.slug]) {
      if (candidate && !seen.has(candidate)) {
        seen.add(candidate);
        params.push({ id: candidate });
      }
    }
  }
  return params;
}

interface ProductPageProps {
  params: Promise<{
    id: string;
  }>;
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const product =
    (await getMergedProduct(id)) ||
    PRODUCT_CATALOG[id] ||
    PRODUCT_CATALOG[id.toLowerCase()] ||
    PRODUCT_CATALOG["cloudlights"];

  return buildProductMetadata(product);
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const canonicalId = resolveCanonicalId(id);

  const [mergedProduct, allProducts, initialReviews] = await Promise.all([
    getMergedProduct(id),
    getAllMergedProducts(),
    getProductReviewsAsync(canonicalId),
  ]);

  const product =
    mergedProduct ||
    PRODUCT_CATALOG[id] ||
    PRODUCT_CATALOG[id.toLowerCase()] ||
    PRODUCT_CATALOG["cloudlights"];

  if (!product) {
    notFound();
  }

  const initialRelatedProducts = allProducts
    .filter((p) => resolveCanonicalId(p.id) !== resolveCanonicalId(product.id))
    .slice(0, 4);

  const productJsonLd = buildProductJsonLd(product, initialReviews);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
      <ProductDetailView
        product={product}
        initialReviews={initialReviews}
        initialRelatedProducts={initialRelatedProducts}
      />
    </>
  );
}
