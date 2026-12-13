"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import type { ExtendedReviewItem } from "@/lib/data/reviews-seed";
import { SEED_REVIEWS_BY_PRODUCT } from "@/lib/data/reviews-seed";
import { sortReviewsNewestFirst } from "@/lib/utils/review-sort";
import { toFreeCdnAssetUrl, toLocalAssetFallback } from "@/lib/utils/free-cdn";
import { Container } from "@/components/ui/Container";

const INITIAL_ALL_REVIEWS: ExtendedReviewItem[] = [
  ...(SEED_REVIEWS_BY_PRODUCT["monitor-backlight"] || []),
  ...(SEED_REVIEWS_BY_PRODUCT["bar-lights"] || []),
  ...(SEED_REVIEWS_BY_PRODUCT["tv-backlight"] || []),
  ...(SEED_REVIEWS_BY_PRODUCT["store"] || []),
];

const PRODUCT_LINK_MAP: Record<string, { label: string; href: string }> = {
  "bar-lights": { label: "Bar Lights", href: "/products/bar-lights" },
  "monitor-backlight": { label: "Monitor Backlight", href: "/products/monitor-backlight" },
  "tv-backlight": { label: "TV Backlight", href: "/products/tv-backlight" },
  "sync-box": { label: "HDMI 2.1 Sync Box Hub", href: "/products/sync-box" },
  store: { label: "Verified Store Review", href: "/store" },
};

export const CustomerReviewsSection: React.FC<{
  reviews?: ExtendedReviewItem[];
  className?: string;
}> = ({ reviews, className = "" }) => {
  const [liveReviews, setLiveReviews] = useState<ExtendedReviewItem[] | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/reviews", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.success && Array.isArray(data.allReviews) && data.allReviews.length > 0) {
          setLiveReviews(sortReviewsNewestFirst(data.allReviews));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const displayReviews = useMemo(() => {
    const base =
      liveReviews && liveReviews.length > 0
        ? liveReviews
        : reviews && reviews.length > 0
          ? reviews
          : INITIAL_ALL_REVIEWS;
    return sortReviewsNewestFirst(base);
  }, [liveReviews, reviews]);

  const [lightboxMedia, setLightboxMedia] = useState<{
    type: "image" | "video";
    url: string;
    author: string;
  } | null>(null);
  const [showAll, setShowAll] = useState(false);

  const visibleReviews = showAll ? displayReviews : displayReviews.slice(0, 6);
  const avgRating =
    displayReviews.length > 0
      ? (
          displayReviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) /
          displayReviews.length
        ).toFixed(1)
      : "5.0";

  return (
    <section
      id="customer-reviews"
      className={`relative w-full bg-transparent py-16 sm:py-24 text-black border-t border-black/10 ${className}`}
    >
      <Container size="wide">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-2.5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-mono font-semibold text-emerald-800">
            <span className="text-amber-500">★★★★★</span>
            <span>{avgRating} / 5.0 Verified Customer Reviews</span>
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-black">
            Loved by Setups Across India
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 font-medium">
            Real feedback, photos &amp; videos from verified LIGHTINMOTION buyers.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleReviews.map((rev) => {
            const productTag = rev.productId
              ? PRODUCT_LINK_MAP[rev.productId] || {
                  label: rev.productName || rev.productId,
                  href: rev.productId === "store" ? "/store" : `/products/${rev.productId}`,
                }
              : undefined;

            return (
              <div
                key={rev.id}
                className="bg-white/90 border border-black/10 rounded-2xl p-5 sm:p-6 shadow-[0_4px_20px_rgba(0,0,0,0.04)] flex flex-col justify-between gap-4 hover:border-black/25 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-black text-white flex items-center justify-center text-xs font-bold shrink-0">
                        {rev.author.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-black truncate">
                            {rev.author}
                          </span>
                          {rev.verified && (
                            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                              ✓ Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-neutral-500 truncate">{rev.date}</p>
                      </div>
                    </div>
                    <span className="text-amber-500 text-xs tracking-tight shrink-0">
                      {"★".repeat(rev.rating)}
                    </span>
                  </div>

                  {rev.title && (
                    <h3 className="text-sm font-extrabold text-black">{rev.title}</h3>
                  )}

                  <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                    {rev.comment}
                  </p>

                  {rev.media && rev.media.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {rev.media.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setLightboxMedia({
                              type: m.type === "video" ? "video" : "image",
                              url: m.url,
                              author: rev.author,
                            })
                          }
                          className="relative w-16 h-16 rounded-xl overflow-hidden border border-black/10 bg-neutral-100 hover:border-black/40 transition-colors cursor-pointer"
                        >
                          {m.type === "video" ? (
                            <div className="w-full h-full relative bg-gradient-to-br from-neutral-800 via-neutral-900 to-black flex flex-col items-center justify-center gap-1 group-hover:from-neutral-700 transition-colors">
                              <span className="w-7 h-7 rounded-full bg-white/95 text-black flex items-center justify-center text-[10px] shadow pl-0.5">
                                ▶
                              </span>
                              <span className="text-[8px] font-mono uppercase tracking-widest text-white/75">
                                Video
                              </span>
                            </div>
                          ) : (
                            <img
                              src={m.url}
                              alt={m.name || `Review by ${rev.author}`}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {productTag && (
                  <div className="pt-3 border-t border-black/8 flex items-center justify-between">
                    <Link
                      href={productTag.href}
                      className="text-[11px] font-semibold text-neutral-600 hover:text-black transition-colors"
                    >
                      Product: <span className="underline">{productTag.label}</span>
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {displayReviews.length > 6 && (
          <div className="mt-8 text-center">
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="px-6 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {showAll
                ? "Show Less Reviews"
                : `View All ${displayReviews.length} Verified Reviews`}
            </button>
          </div>
        )}
      </Container>

      {lightboxMedia && (
        <div
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-[99999] bg-black/90 flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            type="button"
            onClick={() => setLightboxMedia(null)}
            className="fixed top-5 right-5 px-4 py-2 rounded-full bg-white text-black text-xs font-black shadow-xl z-10 cursor-pointer"
          >
            ✕ Close
          </button>
          {lightboxMedia.type === "video" ? (
            <video
              src={toFreeCdnAssetUrl(lightboxMedia.url)}
              preload="auto"
              controls
              autoPlay
              playsInline
              onError={(e) => {
                const fallback = toLocalAssetFallback(e.currentTarget.currentSrc || e.currentTarget.src);
                if (fallback && fallback !== e.currentTarget.src && !e.currentTarget.dataset.fallbackApplied) {
                  e.currentTarget.dataset.fallbackApplied = "1";
                  e.currentTarget.src = fallback;
                }
              }}
              onCanPlay={(e) => {
                const vid = e.currentTarget;
                if (vid.paused) {
                  vid.play().catch(() => {
                    vid.muted = true;
                    vid.play().catch(() => {});
                  });
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-xl shadow-2xl bg-black cursor-default"
            />
          ) : (
            <img
              src={lightboxMedia.url}
              alt={`Setup photo by ${lightboxMedia.author}`}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl cursor-default"
            />
          )}
        </div>
      )}
    </section>
  );
};
