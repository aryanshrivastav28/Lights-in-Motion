import React from "react";
import { StorefrontCatalog } from "@/components/store/StorefrontCatalog";
import { getAllMergedProducts } from "@/lib/data/custom-catalog-store";
import { getAllCombinedReviewsAsync } from "@/lib/data/reviews-store";
import { CORE_SEO_KEYWORDS, SITE_URL } from "@/lib/seo/metadata";
import type { Metadata } from "next";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Ambient Light & Sync Hardware Store | LIGHTINMOTION",
  description:
    "Explore cinema-grade ambient lighting hardware, monitor backlights, TV screen sync boxes, cloud ceiling lights, and ambient desk lamps in India.",
  keywords: CORE_SEO_KEYWORDS,
  alternates: {
    canonical: `${SITE_URL}/store`,
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/store`,
    siteName: "LIGHTINMOTION",
    title: "Ambient Light & Sync Hardware Store | LIGHTINMOTION",
    description:
      "Shop monitor backlights, TV screen sync kits, cloud lights, and RGB ambient lighting systems across India.",
  },
};

export default async function StorePage() {
  const [initialProducts, initialReviews] = await Promise.all([
    getAllMergedProducts(),
    getAllCombinedReviewsAsync(),
  ]);
  return (
    <StorefrontCatalog
      initialProducts={initialProducts}
      initialReviews={initialReviews}
    />
  );
}
