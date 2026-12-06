"use client";

import React, { useRef } from "react";
import dynamic from "next/dynamic";
import { motion, useScroll, useTransform } from "framer-motion";
import { HeroSection } from "@/components/home/hero/HeroSection";
import { HoverExpandGallery } from "@/components/home/HoverExpandGallery";
import { ProductCollectionGrid } from "@/components/home/ProductCollectionGrid";
import { DetailedProduct } from "@/lib/data/product-catalog";
import type { ExtendedReviewItem } from "@/lib/data/reviews-seed";

const ReelsShowcase = dynamic(
  () => import("@/components/shared/ReelsShowcase").then((m) => m.ReelsShowcase),
  { ssr: true }
);
const CustomerReviewsSection = dynamic(
  () =>
    import("@/components/shared/CustomerReviewsSection").then(
      (m) => m.CustomerReviewsSection
    ),
  { ssr: true }
);
const PlatformMarquee = dynamic(
  () => import("@/components/home/PlatformMarquee").then((m) => m.PlatformMarquee),
  { ssr: true }
);

export const StackingHomeWrapper: React.FC<{
  initialProducts?: DetailedProduct[];
  initialReviews?: ExtendedReviewItem[];
}> = ({ initialProducts, initialReviews }) => {
  const heroTrackRef = useRef<HTMLDivElement>(null);

  // Track scroll progress across the 200vh hero-gallery stacking track
  const { scrollYProgress } = useScroll({
    target: heroTrackRef,
    offset: ["start start", "end end"],
  });

  // Scale down & dim Page 1 (Hero) as Page 2 (Gallery) glides over it
  const heroScale = useTransform(scrollYProgress, [0, 0.65], [1, 0.88]);
  const heroOpacity = useTransform(scrollYProgress, [0, 0.65], [1, 0.25]);

  return (
    <div id="homepage-canvas" className="w-full min-h-screen bg-transparent text-black select-none">
      
      {/* DESKTOP / LAPTOP: Stacking 200vh Track with Sticky Hero & Overlap Gliding Animation */}
      <div ref={heroTrackRef} className="hidden sm:block relative w-full h-[200vh]">
        {/* Sticky Page 1 (Hero) - Remains Pinned at Top */}
        <div className="sticky top-0 w-full h-screen z-10 overflow-hidden">
          <motion.div
            style={{
              scale: heroScale,
              opacity: heroOpacity,
            }}
            className="w-full h-full transform-gpu"
          >
            <HeroSection scrollYProgress={scrollYProgress} />
          </motion.div>
        </div>

        {/* Page 2 (Gallery) - Positioned at 100vh so it glides OVER Page 1 on scroll */}
        <div className="absolute top-[100vh] left-0 right-0 z-20 w-full min-h-screen bg-[#fafaf9] shadow-[0_-20px_50px_rgba(0,0,0,0.06)] rounded-t-[48px] border-t border-black/10 overflow-hidden">
          <HoverExpandGallery initialProducts={initialProducts} />
        </div>
      </div>

      {/* MOBILE: Natural, Clean, Non-Sticky Flow Designed Perfectly for Phone Screens */}
      <div className="block sm:hidden w-full">
        <div className="w-full min-h-[90svh] flex flex-col justify-center">
          <HeroSection />
        </div>
        <div className="w-full bg-[#fafaf9] shadow-[0_-12px_36px_rgba(0,0,0,0.05)] rounded-t-[32px] border-t border-black/10 overflow-hidden">
          <HoverExpandGallery initialProducts={initialProducts} />
        </div>
      </div>

      {/* SUBSEQUENT SECTIONS (Follow Page 2 naturally) */}
      <div className="relative z-20 w-full bg-transparent text-black">
        <ProductCollectionGrid initialProducts={initialProducts} />
        <div className="cv-section">
          <ReelsShowcase initialProducts={initialProducts} />
        </div>
        <div className="cv-section">
          <CustomerReviewsSection reviews={initialReviews} />
        </div>
        <div className="cv-section">
          <PlatformMarquee />
        </div>
      </div>
    </div>
  );
};

export default StackingHomeWrapper;
