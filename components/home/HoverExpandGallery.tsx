"use client";

import { AnimatePresence, motion } from "framer-motion";
import React, { useState, useEffect } from "react";
import { cn } from "@/lib/utils/cn";
import { SITE_IMAGES, PRODUCTS_SHOWCASE } from "@/lib/config/site-images";
import { DetailedProduct } from "@/lib/data/product-catalog";
import {
  fetchSyncedCatalog,
  resolveClientCanonicalId,
  subscribeCatalogUpdates,
} from "@/lib/utils/catalog-sync";

export interface GalleryItem {
  src: string;
  alt: string;
  code: string;
  title?: string;
  fallback?: string;
  isVideo?: boolean;
}

const DEFAULT_GALLERY_IMAGES: GalleryItem[] = SITE_IMAGES.gallery;

function isVideoAsset(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith("data:video/") ||
    url.endsWith(".mp4") ||
    url.endsWith(".webm") ||
    url.endsWith(".mov") ||
    url.includes("/video/upload/")
  );
}

function buildGalleryItemsFromProducts(products: DetailedProduct[]): GalleryItem[] {
  const byId = new Map(products.map((p) => [resolveClientCanonicalId(p.id), p]));
  const usedIds = new Set<string>();
  const updated: GalleryItem[] = [];

  for (const slot of PRODUCTS_SHOWCASE) {
    const canonical = resolveClientCanonicalId(slot.id);
    const live = byId.get(canonical);
    if (!live) {
      if (products.length > 0) continue;
      updated.push({
        code: `# ${slot.code}`,
        title: slot.name,
        alt: slot.description,
        src: slot.image,
        fallback: slot.fallbackImage,
        isVideo: isVideoAsset(slot.image),
      });
      continue;
    }
    usedIds.add(canonical);
    const cleanImgs = (live.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
    const primary = (cleanImgs.length > 0 ? cleanImgs[0] : null) || live.video || "/logo.png";
    updated.push({
      code: `# ${slot.code}`,
      title: live.title || slot.name,
      alt: live.shortDescription || live.introduction || slot.description,
      src: primary,
      fallback: "/logo.png",
      isVideo: isVideoAsset(primary) || (cleanImgs.length === 0 && Boolean(live.video)),
    });
  }

  let extraIdx = updated.length + 1;
  for (const prod of products) {
    const canonical = resolveClientCanonicalId(prod.id);
    if (usedIds.has(canonical)) continue;
    const cleanImgs = (prod.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
    const primary = (cleanImgs.length > 0 ? cleanImgs[0] : null) || prod.video || "/logo.png";
    const codeStr = extraIdx < 10 ? `0${extraIdx}` : String(extraIdx);
    extraIdx += 1;
    updated.push({
      code: `# ${codeStr}`,
      title: prod.title,
      alt: prod.shortDescription || prod.introduction || prod.tagline || prod.title,
      src: primary,
      fallback: "/logo.png",
      isVideo: isVideoAsset(primary) || (cleanImgs.length === 0 && Boolean(prod.video)),
    });
  }

  return updated;
}

export const HoverExpandGallery: React.FC<{
  images?: GalleryItem[];
  initialProducts?: DetailedProduct[];
  className?: string;
}> = ({ images, initialProducts, className }) => {
  const [syncedImages, setSyncedImages] = useState<GalleryItem[]>(() =>
    images
      ? images
      : initialProducts && initialProducts.length > 0
        ? buildGalleryItemsFromProducts(initialProducts)
        : DEFAULT_GALLERY_IMAGES
  );

  useEffect(() => {
    if (images) {
      setSyncedImages(images);
      return;
    }

    let mounted = true;
    const syncGallery = async () => {
      const { products } = await fetchSyncedCatalog();
      if (!mounted) return;
      setSyncedImages(buildGalleryItemsFromProducts(products));
    };

    if (!initialProducts || initialProducts.length === 0) {
      syncGallery();
    }
    const unsub = subscribeCatalogUpdates(() => {
      syncGallery();
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, [images, initialProducts]);

  return (
    <section
      id="hardware-showcase"
      className="w-full pt-10 sm:pt-24 pb-14 sm:pb-24 bg-transparent text-black overflow-hidden select-none border-t border-black/10 font-sans scroll-mt-20"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 mb-6 sm:mb-10 text-center">
        <h2 className="text-2xl sm:text-6xl lg:text-7xl font-sans font-black tracking-tight text-black uppercase leading-[1.08] sm:leading-[1.05]">
          LIGHT IN MOTION<br />HARDWARE SHOWCASE
        </h2>
      </div>

      <div className="flex h-full w-full items-center justify-center overflow-hidden">
        <HoverExpand_001 className={className} images={syncedImages} />
      </div>
    </section>
  );
};

export const HoverExpand_001 = ({
  images,
  className,
}: {
  images: GalleryItem[];
  className?: string;
}) => {
  const [activeImage, setActiveImage] = useState<number>(0);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setActiveImage(index);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setActiveImage((prev) => (prev + 1) % images.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setActiveImage((prev) => (prev - 1 + images.length) % images.length);
    }
  };

  return (
    <div
      className={cn("relative w-full max-w-7xl px-3 sm:px-6 font-sans", className)}
    >
      <div className="w-full">
        <div
          role="tablist"
          aria-label="Light in Motion Hardware Modules"
          className="flex w-full items-center justify-start sm:justify-center gap-2 sm:gap-3 overflow-x-auto py-4 sm:py-6 px-1 sm:px-2 no-scrollbar scroll-smooth"
        >
          {images.map((image, index) => {
            const isActive = activeImage === index;
            const showVideo = image.isVideo || isVideoAsset(image.src);

            return (
              <motion.div
                key={index}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                aria-label={image.title || image.alt}
                className={cn(
                  "relative cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl border shrink-0 transform-gpu focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 focus-visible:ring-offset-white flex flex-col justify-between",
                  isActive
                    ? "border-black/70 shadow-[0_10px_35px_rgba(0,0,0,0.12)] bg-white/95"
                    : "border-black/10 hover:border-black/30 bg-white/80"
                )}
                initial={false}
                animate={{
                  width: isActive
                    ? isMobile
                      ? "min(21rem, calc(100vw - 4.5rem))"
                      : "26rem"
                    : isMobile
                      ? "2.75rem"
                      : "4.5rem",
                  height: isMobile ? "22rem" : "30rem",
                }}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 28,
                  mass: 0.75,
                }}
                onClick={() => setActiveImage(index)}
                onHoverStart={() => setActiveImage(index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
              >
                {/* Full-Cover Edge-to-Edge Product Image or Video */}
                <div className="relative w-full h-full overflow-hidden bg-neutral-100 flex items-center justify-center">
                  {showVideo && (isActive || !isMobile) ? (
                    <video
                      src={image.src}
                      autoPlay={isActive}
                      preload={isActive ? "metadata" : "none"}
                      loop
                      muted
                      playsInline
                      className="w-full h-full object-cover object-center pointer-events-none"
                    />
                  ) : showVideo && image.fallback ? (
                    <img
                      src={image.fallback}
                      alt={image.alt}
                      loading="lazy"
                      className="w-full h-full object-cover object-center pointer-events-none"
                    />
                  ) : (
                    <motion.img
                      src={image.src}
                      onError={(e) => {
                        if (image.fallback) {
                          (e.target as HTMLImageElement).src = image.fallback;
                        }
                      }}
                      animate={{
                        scale: isActive ? 1.04 : 1,
                        opacity: isActive ? 1 : 0.65,
                      }}
                      transition={{
                        type: "spring",
                        stiffness: 280,
                        damping: 26,
                      }}
                      className="w-full h-full object-cover object-center pointer-events-none transform-gpu"
                      alt={image.alt}
                      loading="lazy"
                    />
                  )}

                  {/* Active Card Gradient Overlay */}
                  <AnimatePresence>
                    {isActive && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none"
                      />
                    )}
                  </AnimatePresence>
                </div>

                {/* Active Module Info Bottom Bar */}
                <AnimatePresence>
                  {isActive && (
                    <motion.div
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 14 }}
                      transition={{
                        type: "spring",
                        stiffness: 320,
                        damping: 28,
                      }}
                      className="absolute bottom-0 left-0 right-0 z-20 p-3.5 sm:p-5 bg-white/95 md:backdrop-blur-md border-t border-black/10 pointer-events-none flex flex-col items-start justify-end shadow-lg"
                    >
                      <span className="text-[10px] sm:text-xs font-mono text-neutral-600 font-semibold tracking-widest uppercase">
                        {image.code}
                      </span>
                      {image.title && (
                        <h3 className="text-base sm:text-xl font-sans font-extrabold text-black mt-0.5 tracking-tight line-clamp-1 sm:line-clamp-none">
                          {image.title}
                        </h3>
                      )}
                      <p className="text-xs sm:text-sm md:text-base font-sans text-neutral-700 mt-1 leading-snug sm:leading-relaxed line-clamp-2 font-normal tracking-normal break-words w-full">
                        {image.alt}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Inactive Vertical Label */}
                {!isActive && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center p-2 pointer-events-none">
                    <span className="text-[9px] sm:text-[10px] font-mono tracking-widest text-neutral-600 uppercase rotate-[-90deg] whitespace-nowrap font-bold">
                      {image.code}
                    </span>
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Mobile Navigation Dots Indicator */}
        <div className="flex sm:hidden items-center justify-center gap-1.5 mt-2">
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActiveImage(i)}
              aria-label={`View module ${i + 1}`}
              className={cn(
                "h-1.5 rounded-full transition-all duration-300",
                activeImage === i ? "w-6 bg-black" : "w-1.5 bg-neutral-300"
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export default HoverExpandGallery;
