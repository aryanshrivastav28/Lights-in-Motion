import React from "react";
import { StackingHomeWrapper } from "@/components/home/StackingHomeWrapper";
import { getAllMergedProducts } from "@/lib/data/custom-catalog-store";
import { getAllCombinedReviewsAsync } from "@/lib/data/reviews-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Light in Motion | Immersive Ambient Lighting for Gaming & Cinema",
  description:
    "A cinema experience at home. Premium ambient RGB lighting engineered for gaming setups, PC monitors, TVs, and home theaters with real-time zero-latency sync.",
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
