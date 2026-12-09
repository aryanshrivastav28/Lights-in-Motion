import React from "react";
import { StackingHomeWrapper } from "@/components/home/StackingHomeWrapper";
import { getAllMergedProducts } from "@/lib/data/custom-catalog-store";
import { getAllCombinedReviewsAsync } from "@/lib/data/reviews-store";
import { CORE_SEO_KEYWORDS, SITE_URL } from "@/lib/seo/metadata";

export const revalidate = 3600;

export const metadata = {
  title: "Light in Motion | Ambient Light, Monitor Backlight & TV Screen Sync India",
  description:
    "A cinema experience at home. Shop real-time ambient RGB lighting, monitor backlights, TV sync kits, HDMI sync boxes, cloud lights, and gaming desk lamps in India.",
  keywords: CORE_SEO_KEYWORDS,
  alternates: {
    canonical: SITE_URL,
  },
};

export default async function HomePage() {
  const [initialProducts, initialReviews] = await Promise.all([
    getAllMergedProducts(),
    getAllCombinedReviewsAsync(),
  ]);
  return (
    <StackingHomeWrapper
      initialProducts={initialProducts}
      initialReviews={initialReviews}
    />
  );
}
