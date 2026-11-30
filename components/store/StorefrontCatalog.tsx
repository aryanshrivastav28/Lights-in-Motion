"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { PRODUCT_CATALOG } from "@/lib/data/product-catalog";
import { useLocalization } from "@/context/LocalizationContext";
import { Container } from "@/components/ui/Container";
import { ReelsShowcase } from "@/components/shared/ReelsShowcase";
import { ArrowLeftIcon } from "@/components/ui/Icons";
import { getAllMediaFromDB } from "@/lib/utils/media-db";

export const StorefrontCatalog: React.FC = () => {
  const { t, formatPrice } = useLocalization();
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Get distinct products from catalog (ignoring aliases) and dynamically sync with admin updates
  const [catalogProducts, setCatalogProducts] = useState(() =>
    Object.values(PRODUCT_CATALOG).filter(
      (product, index, self) => self.findIndex((p) => p.id === product.id) === index
    )
  );

  React.useEffect(() => {
    const applyCatalogSync = (mediaMap?: Record<string, any>, overrides?: Record<string, any>) => {
      setCatalogProducts((prev) =>
        prev.map((p) => {
          const m = mediaMap?.[p.id] || mediaMap?.[p.slug];
          const ov = overrides?.[p.id] || overrides?.[p.slug];
          let updatedImages = p.images;
          let updatedVideo = p.video;
          let updatedTitle = p.title;
          let updatedPrice = p.basePriceInINR;

          if (ov) {
            if (ov.images && ov.images.length > 0) updatedImages = ov.images;
            if (ov.video !== undefined) updatedVideo = ov.video;
            if (ov.title) updatedTitle = ov.title;
            if (ov.basePriceInINR) updatedPrice = ov.basePriceInINR;
          }
          if (m) {
            if (m.images && m.images.length > 0) updatedImages = m.images;
            if (m.video !== undefined) updatedVideo = m.video;
          }
          return {
            ...p,
            title: updatedTitle,
            basePriceInINR: updatedPrice,
            images: Array.from(new Set(updatedImages || [])),
            video: updatedVideo,
          };
        })
      );
    };

    // 1. Check IndexedDB
    getAllMediaFromDB().then((mediaMap) => {
      if (Object.keys(mediaMap).length > 0) {
        applyCatalogSync(mediaMap);
      }
    }).catch(() => {});

    try {
      const stored = localStorage.getItem("lim_catalog_overrides_v1");
      if (stored) {
        const overrides = JSON.parse(stored);
        applyCatalogSync(undefined, overrides);
      }
    } catch {}

    fetch("/api/products")
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data?.overrides) {
          applyCatalogSync(undefined, data.overrides);
        }
      })
      .catch(() => {});

    const handleUpdate = (e: any) => {
      if (e.detail?.id) {
        const d = e.detail;
        setCatalogProducts((prev) =>
          prev.map((p) => (p.id === d.id || p.slug === d.slug ? { ...p, ...d, images: Array.from(new Set(d.images || p.images)) } : p))
        );
      }
      getAllMediaFromDB().then((mediaMap) => {
        try {
          const stored = localStorage.getItem("lim_catalog_overrides_v1");
          const overrides = stored ? JSON.parse(stored) : {};
          applyCatalogSync(mediaMap, overrides);
        } catch {
          applyCatalogSync(mediaMap);
        }
      }).catch(() => {});
    };
    window.addEventListener("lim_catalog_updated", handleUpdate);
    return () => window.removeEventListener("lim_catalog_updated", handleUpdate);
  }, []);

  const categories = [
    { id: "ALL", label: "All Products" },
    { id: "TV Sync Set", label: "TV Sync Set" },
    { id: "Monitor Sync Set", label: "Monitor Sync Set" },
    { id: "LIGHTINMOTION Collection", label: "LIGHTINMOTION Collection" },
  ];

  const filteredProducts = catalogProducts.filter((product) => {
    const matchesCategory =
      activeCategory === "ALL" || product.category === activeCategory;
    const matchesSearch =
      searchQuery === "" ||
      product.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.headline.toLowerCase().includes(searchQuery.toLowerCase()) ||
      product.introduction.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <div className="w-full pt-24 sm:pt-28 pb-16 min-h-[85vh] text-black">
      <Container size="wide">
        {/* Header Section matching reference */}
        <div className="text-center space-y-4 mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-semibold text-neutral-700">
            <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
            <span className="tracking-wide">Hardware Collection</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-black font-sans leading-tight">
            Light in Motion Store
          </h1>
          <p className="text-sm sm:text-base text-neutral-700 max-w-xl mx-auto leading-relaxed font-sans font-medium">
            Cinema-grade ambient lighting systems, sync boxes, and custom display backlights for monitors and home theaters.
          </p>

          <div className="pt-2 flex justify-center items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/80 hover:bg-white border border-black/15 text-xs font-bold text-black transition-colors cursor-pointer shadow-xs"
            >
              <ArrowLeftIcon size={12} />
              <span>Return Home</span>
            </Link>
          </div>
        </div>

        {/* Filter Tabs and Search Bar */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-12">
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 bg-white/80 backdrop-blur-md p-1.5 rounded-full border border-black/10 shadow-sm">
            {categories.map((cat) => {
              const isActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-4 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer ${
                    isActive
                      ? "bg-black text-white shadow-md scale-100 font-bold"
                      : "text-neutral-600 hover:text-black hover:bg-black/5"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Search Box */}
          <div className="relative w-full md:w-72">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full bg-white/80 border border-black/15 rounded-full px-4 py-2 text-xs sm:text-sm text-black placeholder:text-neutral-500 outline-none focus:border-black/40 transition-colors pl-9"
            />
            <svg
              className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </div>
        </div>

        {/* Responsive Product Grid matching homepage 4-column layout */}
        {filteredProducts.length === 0 ? (
          <div className="text-center py-20 px-4 rounded-2xl border border-dashed border-black/15 bg-white/50 max-w-md mx-auto space-y-3">
            <h3 className="text-base font-bold text-black">No products found</h3>
            <p className="text-xs text-neutral-600 font-sans">
              Try adjusting your search or category filter.
            </p>
            <button
              onClick={() => {
                setActiveCategory("ALL");
                setSearchQuery("");
              }}
              className="px-4 py-2 bg-black text-white rounded-full text-xs font-bold transition-colors cursor-pointer hover:bg-neutral-800"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-6">
            {filteredProducts.map((product) => (
              <div
                key={product.id}
                className="bg-white/90 rounded-xl sm:rounded-2xl p-2.5 sm:p-5 border border-black/10 shadow-[0_2px_12px_rgba(0,0,0,0.04)] sm:shadow-[0_4px_20px_rgba(0,0,0,0.06)] flex flex-col justify-between relative hover:border-black/30 hover:shadow-[0_10px_30px_rgba(0,0,0,0.12)] transition-all duration-300 group"
              >
                {/* Top Badge */}
                <div className="flex items-start justify-between relative z-10 min-h-[20px] sm:min-h-[28px]">
                  <span className="text-white font-extrabold text-[9px] sm:text-[11px] uppercase tracking-wider px-2 sm:px-3 py-0.5 sm:py-1 rounded-r-md rounded-tl-md shadow-xs font-sans bg-[#E52E2E]">
                    {product.badge}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-0.5 rounded-full">
                    IN STOCK
                  </span>
                </div>

                {/* Product Image Stage */}
                <Link
                  href={`/products/${product.slug}`}
                  className="relative w-full aspect-square sm:aspect-[3/4] my-2 sm:my-3.5 overflow-hidden rounded-lg sm:rounded-xl bg-[#ECEAE4] border border-black/5 shadow-inner block"
                >
                  {(() => {
                    const cleanImgs = (product.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
                    const primary = (cleanImgs.length > 0 ? cleanImgs[0] : null) || product.video;
                    const isVid = primary?.endsWith(".mp4") || primary?.startsWith("data:video/") || (cleanImgs.length === 0 && !!product.video);

                    return isVid ? (
                      <video
                        src={primary}
                        autoPlay
                        loop
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Image
                        src={primary || "/logo.png"}
                        alt={product.title}
                        fill
                        sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    );
                  })()}
                </Link>

                {/* Deal Banner */}
                <div className="bg-amber-50 text-amber-900 border border-amber-200 text-[9px] sm:text-xs font-semibold py-0.5 sm:py-1.5 px-1.5 sm:px-3 rounded-md sm:rounded-lg flex items-center justify-center gap-1 sm:gap-1.5 shadow-2xs mb-2 sm:mb-3 text-center">
                  <svg
                    className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-amber-700"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V6a2 2 0 10-2 2h2zm0 13C10.832 21 2 21 2 12c0-3.314 2.686-6 6-6h8c3.314 0 6 2.686 6 6 0 9-8.832 9-10 9z"
                    />
                  </svg>
                  <span className="truncate">Diwali Special Deal</span>
                </div>

                {/* Title & Price Information */}
                <div className="space-y-1 sm:space-y-2 mt-0.5 sm:mt-1 flex-1 flex flex-col justify-between">
                  <Link href={`/products/${product.slug}`} className="block">
                    <h3 className="text-black font-bold text-xs sm:text-base leading-snug line-clamp-2 min-h-[2rem] sm:min-h-[2.6rem] group-hover:text-neutral-700 transition-colors">
                      {product.title}
                    </h3>
                  </Link>

                  {/* Price Row dynamically formatted according to selected currency */}
                  <div className="flex flex-wrap items-baseline gap-1 sm:gap-2 pt-0.5 sm:pt-1">
                    <span className="text-black font-black text-xs sm:text-xl tracking-tight">
                      {formatPrice(product.basePriceInINR)}
                    </span>
                    {product.compareAtPriceInINR && (
                      <span className="text-neutral-500 line-through text-[10px] sm:text-sm font-normal">
                        {formatPrice(product.compareAtPriceInINR)}
                      </span>
                    )}
                  </div>
                </div>

                {/* CTA Button */}
                <Link
                  href={`/products/${product.slug}`}
                  className="bg-black hover:bg-neutral-800 text-white font-bold text-[11px] sm:text-base py-2 sm:py-3 px-2 sm:px-4 rounded-lg sm:rounded-xl w-full flex items-center justify-center gap-1.5 sm:gap-2 mt-2.5 sm:mt-4 transition-colors duration-200 shadow-md group/btn"
                >
                  <span>Shop Now</span>
                  <svg
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform group-hover/btn:translate-x-1"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2.5}
                      d="M14 5l7 7m0 0l-7 7m7-7H3"
                    />
                  </svg>
                </Link>
              </div>
            ))}
          </div>
        )}
      </Container>

      {/* Watch. Explore. Choose. Reels Video Showcase on Store Page */}
      <ReelsShowcase className="mt-20 border-t border-black/10" />
    </div>
  );
};

export default StorefrontCatalog;
