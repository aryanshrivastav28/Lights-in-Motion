"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useLocalization } from "@/context/LocalizationContext";
import { PRODUCT_CATALOG, DetailedProduct } from "@/lib/data/product-catalog";
import {
  fetchSyncedCatalog,
  getBaseUniqueProducts,
  subscribeCatalogUpdates,
} from "@/lib/utils/catalog-sync";

export interface CollectionProduct {
  id: string;
  badgeText: string;
  badgeKey?: "bestSelling" | "sale";
  title: string;
  titleKey?: string;
  defaultTitle: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  category: "TV Sync Set" | "Monitor Sync Set" | "LIGHTINMOTION Collection";
  slug: string;
}

function toCollectionItem(p: DetailedProduct): CollectionProduct {
  const cleanImgs = (p.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
  const media = (cleanImgs.length > 0 ? cleanImgs[0] : null) || p.video || "/logo.png";
  const baseDefault = PRODUCT_CATALOG[p.id];
  return {
    id: p.id,
    badgeText: p.badge || "BEST SELLING",
    badgeKey: p.badge === "SALE" ? "sale" : "bestSelling",
    title: p.title,
    titleKey: p.titleKey,
    defaultTitle: baseDefault ? baseDefault.title : p.title,
    price: p.basePriceInINR,
    compareAtPrice: p.compareAtPriceInINR,
    image: media,
    category: p.category || "LIGHTINMOTION Collection",
    slug: p.slug || p.id,
  };
}

export const ProductCollectionGrid: React.FC<{ initialProducts?: DetailedProduct[] }> = ({
  initialProducts,
}) => {
  const { t, formatPrice } = useLocalization();
  const [activeTab, setActiveTab] = useState<string>("LIGHTINMOTION Collection");
  const [displayProducts, setDisplayProducts] = useState<CollectionProduct[]>(() =>
    (initialProducts && initialProducts.length > 0
      ? initialProducts
      : getBaseUniqueProducts()
    ).map(toCollectionItem)
  );

  useEffect(() => {
    let mounted = true;
    const syncAll = async () => {
      const { products } = await fetchSyncedCatalog();
      if (mounted) {
        setDisplayProducts(products.map(toCollectionItem));
      }
    };

    if (!initialProducts || initialProducts.length === 0) {
      syncAll();
    }
    const unsubscribe = subscribeCatalogUpdates(() => {
      syncAll();
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [initialProducts]);

  const tabs = [
    { id: "LIGHTINMOTION Collection", labelKey: "lightinmotionCollection" },
    { id: "TV Sync Set", labelKey: "tvSyncSet" },
    { id: "Monitor Sync Set", labelKey: "monitorSyncSet" },
  ];

  const filteredProducts = displayProducts.filter((product) => {
    if (activeTab === "LIGHTINMOTION Collection") return true;
    return product.category === activeTab;
  });

  return (
    <section
      id="products"
      className="relative w-full bg-transparent py-14 sm:py-24 px-3 sm:px-6 md:px-10 text-black font-sans select-none border-t border-black/10 scroll-mt-16"
    >
      {/* Top Filter Category Tabs with Zero Mobile Clipping */}
      <div className="w-full mb-8 sm:mb-14 overflow-x-auto no-scrollbar px-3 sm:px-6">
        <div className="flex sm:justify-center justify-start items-center min-w-max mx-auto">
          <div className="bg-white/90 backdrop-blur-md p-1 sm:p-1.5 rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.06)] border border-black/10 inline-flex items-center gap-1 sm:gap-2">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 sm:px-8 py-2 sm:py-3 rounded-full font-bold text-xs sm:text-sm tracking-wide transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-black text-white shadow-[0_4px_12px_rgba(0,0,0,0.2)] scale-100"
                      : "text-neutral-600 hover:text-black hover:bg-black/5"
                  }`}
                >
                  {tab.id === "LIGHTINMOTION Collection" ? "All Products" : t(tab.labelKey)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Amazon-Style Multi-Product 2-Column Mobile & 4-Column Desktop Grid */}
      <div className="max-w-[1400px] mx-auto grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-6">
        {filteredProducts.map((product) => {
          const isEditedTitle = product.title !== product.defaultTitle;
          const displayTitle =
            isEditedTitle || !product.titleKey ? product.title : t(product.titleKey);
          const isVideoMedia =
            product.image?.endsWith(".mp4") ||
            product.image?.endsWith(".webm") ||
            product.image?.endsWith(".mov") ||
            product.image?.startsWith("data:video/") ||
            product.image?.includes("/video/upload/");

          return (
            <div
              key={product.id}
              className="bg-white/90 backdrop-blur-xs rounded-xl sm:rounded-2xl p-2.5 sm:p-5 border border-black/10 shadow-[0_2px_12px_rgba(0,0,0,0.04)] sm:shadow-[0_4px_24px_rgba(0,0,0,0.06)] flex flex-col justify-between relative hover:border-black/25 hover:shadow-[0_12px_36px_rgba(0,0,0,0.12)] transition-all duration-300 group"
            >
              {/* Top Badges Header */}
              <div className="flex items-start justify-between relative z-10 min-h-[20px] sm:min-h-[28px]">
                <span className="text-white font-black text-[9px] sm:text-[11px] uppercase tracking-wider px-2 sm:px-3 py-0.5 sm:py-1 rounded-r-md rounded-tl-md shadow-xs font-sans bg-black">
                  {product.badgeText}
                </span>
              </div>

              {/* Product Image Stage (Square / Balanced for Amazon-style 2-column mobile) */}
              <Link
                href={`/products/${product.slug}`}
                className="relative w-full aspect-square sm:aspect-[3/4] my-2 sm:my-3.5 overflow-hidden rounded-lg sm:rounded-xl bg-neutral-100 border border-black/5 shadow-inner block"
              >
                {isVideoMedia ? (
                  <video
                    src={product.image}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={product.image || "/logo.png"}
                    alt={displayTitle}
                    fill
                    loading="eager"
                    decoding="async"
                    unoptimized={
                      product.image?.startsWith("data:") ||
                      product.image?.startsWith("http") ||
                      product.image?.startsWith("/api/")
                    }
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                )}
              </Link>

              {/* Deal Banner */}
              <div className="bg-neutral-100 text-neutral-800 border border-black/10 text-[9px] sm:text-xs font-semibold py-0.5 sm:py-1.5 px-1.5 sm:px-3 rounded-md sm:rounded-lg flex items-center justify-center gap-1 sm:gap-1.5 mb-2 sm:mb-3 text-center">
                <svg
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-neutral-700"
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
                <span className="truncate">{t("diwaliDeal")}</span>
              </div>

              {/* Title & Price Information */}
              <div className="space-y-1 sm:space-y-2 mt-0.5 sm:mt-1 flex-1 flex flex-col justify-between">
                <Link href={`/products/${product.slug}`} className="block">
                  <h3 className="text-black font-extrabold text-xs sm:text-base leading-snug line-clamp-2 min-h-[2rem] sm:min-h-[2.6rem] group-hover:text-neutral-700 transition-colors">
                    {displayTitle}
                  </h3>
                </Link>

                {/* Price Row dynamically formatted according to selected currency */}
                <div className="flex flex-wrap items-baseline gap-1 sm:gap-2 pt-0.5 sm:pt-1">
                  <span className="text-black font-black text-xs sm:text-xl tracking-tight">
                    {formatPrice(product.price)}
                  </span>
                  {product.compareAtPrice && product.compareAtPrice > product.price && (
                    <span className="text-neutral-400 line-through text-[10px] sm:text-sm font-normal">
                      {formatPrice(product.compareAtPrice)}
                    </span>
                  )}
                </div>
              </div>

              {/* CTA Button */}
              <Link
                href={`/products/${product.slug}`}
                className="bg-black hover:bg-neutral-800 text-white font-bold text-[11px] sm:text-base py-2 sm:py-3 px-2 sm:px-4 rounded-lg sm:rounded-xl w-full flex items-center justify-center gap-1.5 sm:gap-2 mt-2.5 sm:mt-4 transition-colors duration-200 shadow-md group/btn"
              >
                <span>{t("shopNow")}</span>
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
          );
        })}
      </div>

      {/* Floating WhatsApp Action Button */}
      <a
        href="https://wa.me/"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Chat on WhatsApp"
        className="fixed bottom-6 right-6 z-50 bg-[#25D366] hover:bg-[#20bd5a] text-white p-3.5 sm:p-4 rounded-full shadow-2xl flex items-center justify-center transition-transform hover:scale-110 active:scale-95"
      >
        <svg className="w-6 h-6 sm:w-7 sm:h-7 fill-current" viewBox="0 0 24 24">
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-1.002 3.66 3.745-.983z" />
        </svg>
      </a>
    </section>
  );
};

export default ProductCollectionGrid;
