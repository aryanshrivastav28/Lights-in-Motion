"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils/cn";
import {
  fetchSyncedCatalog,
  resolveClientCanonicalId,
  subscribeCatalogUpdates,
} from "@/lib/utils/catalog-sync";
import { toFreeCdnAssetUrl, toLocalAssetFallback } from "@/lib/utils/free-cdn";

import { DetailedProduct } from "@/lib/data/product-catalog";

export interface ReelItem {
  id: string;
  filename: string;
  src: string;
  title: string;
  badge?: "FEATURED" | "TOP SELLING" | "TRENDING" | "NEW";
  productTitle: string;
  productSlug: string;
  productImage: string;
  instagramUrl?: string;
}

// Fallback initial reels in case API is loading
const INITIAL_REELS: ReelItem[] = [
  {
    id: "instagram-reel-1",
    filename: "instagram-reel-1.mp4",
    src: "/reels/instagram-reel-1.mp4",
    title: "LightinMotion Gaming Sync Demo",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DdlxarRgn2s/",
  },
  {
    id: "instagram-reel-2",
    filename: "instagram-reel-2.mp4",
    src: "/reels/instagram-reel-2.mp4",
    title: "Gaming Monitor Sync by @playrigx",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dgm598YJ7p8/",
  },
  {
    id: "instagram-reel-3",
    filename: "instagram-reel-3.mp4",
    src: "/reels/instagram-reel-3.mp4",
    title: "LightinMotion TV Sync Ambient Setup",
    badge: "TRENDING",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DbKqkjayGau/",
  },
  {
    id: "instagram-reel-4",
    filename: "instagram-reel-4.mp4",
    src: "/reels/instagram-reel-4.mp4",
    title: "Monitor Sync Lights by @destinyonapc",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfSCcTaKRgd/",
  },
  {
    id: "instagram-reel-5",
    filename: "instagram-reel-5.mp4",
    src: "/reels/instagram-reel-5.mp4",
    title: "Ambient Setup Transformation by @chirag.ackerman",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DeCC4DbCWXs/",
  },
  {
    id: "instagram-reel-6",
    filename: "instagram-reel-6.mp4",
    src: "/reels/instagram-reel-6.mp4",
    title: "RDR2 Gaming Sync by @pulkiitsaboo",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DbyAFnpv6eH/",
  },
  {
    id: "instagram-reel-7",
    filename: "instagram-reel-7.mp4",
    src: "/reels/instagram-reel-7.mp4",
    title: "Anime Night Scene Sync Showcase",
    badge: "NEW",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Df34HNCPACU/",
  },
  {
    id: "instagram-reel-8",
    filename: "instagram-reel-8.mp4",
    src: "/reels/instagram-reel-8.mp4",
    title: "Desk Lighting Setup by @deskify._",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DgfHaj9hlJI/",
  },
  {
    id: "instagram-reel-9",
    filename: "instagram-reel-9.mp4",
    src: "/reels/instagram-reel-9.mp4",
    title: "Clean Aesthetic Desk Setup Showcase",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DgZaQDdzlyk/",
  },
  {
    id: "instagram-reel-10",
    filename: "instagram-reel-10.mp4",
    src: "/reels/instagram-reel-10.mp4",
    title: "Real-Time Display Sync by Samarth Deore",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DdMW8MOovOw/",
  },
  {
    id: "instagram-reel-11",
    filename: "instagram-reel-11.mp4",
    src: "/reels/instagram-reel-11.mp4",
    title: "Ambient Cloud Ceiling Light Setup",
    badge: "FEATURED",
    productTitle: "LightinMotion Cloud Lights",
    productSlug: "cloudlights",
    productImage: "/products/cloudlights/main.jpg",
    instagramUrl: "https://www.instagram.com/reel/DdggLwpSxaT/",
  },
  {
    id: "instagram-reel-12",
    filename: "instagram-reel-12.mp4",
    src: "/reels/instagram-reel-12.mp4",
    title: "Screen Sync Setup by M Visuals",
    badge: "TRENDING",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfZLqx1P5xq/",
  },
  {
    id: "instagram-reel-13",
    filename: "instagram-reel-13.mp4",
    src: "/reels/instagram-reel-13.mp4",
    title: "Gaming Room Sync Setup by Chirag",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DcgPqo3iGsn/",
  },
  {
    id: "instagram-reel-14",
    filename: "instagram-reel-14.mp4",
    src: "/reels/instagram-reel-14.mp4",
    title: "Anime Monitor Sync Setup by Guneet Singh",
    badge: "FEATURED",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DfbrAFDhy_f/",
  },
  {
    id: "instagram-reel-15",
    filename: "instagram-reel-15.mp4",
    src: "/reels/instagram-reel-15.mp4",
    title: "Real-Time RGB Sync Setup by @reckneo_ig",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/DVX5tQWD2bK/",
  },
  {
    id: "instagram-reel-16",
    filename: "instagram-reel-16.mp4",
    src: "/reels/instagram-reel-16.mp4",
    title: "LightinMotion TV Screen Sync Ambient Showcase",
    badge: "TRENDING",
    productTitle: "LightinMotion TV Backlight",
    productSlug: "tv-backlight",
    productImage: "/products/tv-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dg2bmyHyXhq/",
  },
  {
    id: "instagram-reel-17",
    filename: "instagram-reel-17.mp4",
    src: "/reels/instagram-reel-17.mp4",
    title: "PC Display Sync Vibe by M Visuals",
    badge: "NEW",
    productTitle: "LightinMotion Monitor Backlight",
    productSlug: "monitor-backlight",
    productImage: "/products/monitor-backlight/main.png",
    instagramUrl: "https://www.instagram.com/reel/Dg438_HosPO/",
  },
];

function applyProductsToReels(list: ReelItem[], products?: DetailedProduct[]): ReelItem[] {
  if (!products || products.length === 0) return list;
  const byId = new Map(products.map((p) => [resolveClientCanonicalId(p.id), p]));
  return list.map((r) => {
    const live = byId.get(resolveClientCanonicalId(r.productSlug));
    if (!live) return r;
    const cleanImgs = (live.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
    return {
      ...r,
      productTitle: live.title || r.productTitle,
      productImage: cleanImgs[0] || live.video || r.productImage,
    };
  });
}

function getReelPosterUrl(reel?: ReelItem): string | undefined {
  if (!reel?.src) return reel?.productImage;
  const match = reel.src.match(/\/reels\/(instagram-reel-\d+)\.mp4/i);
  if (match?.[1]) {
    return toFreeCdnAssetUrl(`/reels/posters/${match[1]}.jpg`);
  }
  return reel.productImage || undefined;
}

export const ReelsShowcase: React.FC<{
  className?: string;
  initialProducts?: DetailedProduct[];
}> = ({ className, initialProducts }) => {
  const [reels, setReels] = useState<ReelItem[]>(() =>
    applyProductsToReels(INITIAL_REELS, initialProducts)
  );
  const [activeReelIndex, setActiveReelIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false); // Audio enabled by default as requested!
  const [volume, setVolume] = useState<number>(1.0);
  const [progress, setProgress] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<boolean>(false);

  const carouselRef = useRef<HTMLDivElement>(null);
  const modalVideoRef = useRef<HTMLVideoElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const cardRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const cardVideoRefs = useRef<Map<number, HTMLVideoElement>>(new Map());
  const [sectionInView, setSectionInView] = useState(false);
  const [sectionVisible, setSectionVisible] = useState(false);
  const [visibleCards, setVisibleCards] = useState<number[]>([0, 1]);
  const [readyCardVideos, setReadyCardVideos] = useState<Record<number, boolean>>({});

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSectionInView(true);
      setSectionVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const isVis = entries.some((entry) => entry.isIntersecting);
        setSectionVisible(isVis);
        if (isVis) {
          setSectionInView(true);
        }
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Only decode/play the 1-2 reel cards visible horizontally inside the carousel
  useEffect(() => {
    if (!sectionInView || typeof IntersectionObserver === "undefined") return;
    const rootEl = carouselRef.current;
    if (!rootEl) return;

    const visibleSet = new Set<number>([0, 1]);
    const io = new IntersectionObserver(
      (entries) => {
        let changed = false;
        for (const entry of entries) {
          const rawIdx = (entry.target as HTMLElement).dataset.reelIndex;
          const idx = rawIdx !== undefined ? Number(rawIdx) : -1;
          if (idx < 0) continue;
          if (entry.isIntersecting) {
            if (!visibleSet.has(idx)) {
              visibleSet.add(idx);
              changed = true;
            }
          } else if (visibleSet.delete(idx)) {
            changed = true;
          }
        }
        if (changed) {
          setVisibleCards(Array.from(visibleSet).sort((a, b) => a - b));
        }
      },
      { root: rootEl, rootMargin: "0px 40px", threshold: 0.2 }
    );

    cardRefs.current.forEach((node) => {
      if (node) io.observe(node);
    });

    return () => io.disconnect();
  }, [sectionInView, reels.length]);

  // Play only visible cards (and pause all cards when modal opens or section leaves viewport)
  useEffect(() => {
    const activeSet = new Set(visibleCards.slice(0, 3));
    cardVideoRefs.current.forEach((vid, idx) => {
      if (!vid) return;
      if (activeReelIndex === null && sectionVisible && activeSet.has(idx)) {
        if (vid.paused) {
          vid.play().catch(() => {});
        }
      } else if (!vid.paused) {
        vid.pause();
      }
    });
  }, [visibleCards, sectionVisible, activeReelIndex]);

  // Fetch dynamically from /api/reels when section nears viewport or updates arrive
  useEffect(() => {
    if (!sectionInView) return;
    let mounted = true;
    const syncReelsAndCatalog = async () => {
      let baseReels = INITIAL_REELS;
      try {
        const res = await fetch("/api/reels", { cache: "no-store" });
        const data = await res.json();
        if (data.success && Array.isArray(data.reels) && data.reels.length > 0) {
          baseReels = data.reels;
        }
      } catch {
        // Fallback to INITIAL_REELS
      }

      try {
        const productsList =
          initialProducts && initialProducts.length > 0
            ? initialProducts
            : (await fetchSyncedCatalog()).products;
        const byId = new Map(productsList.map((p) => [resolveClientCanonicalId(p.id), p]));
        baseReels = baseReels.map((r) => {
          const live = byId.get(resolveClientCanonicalId(r.productSlug));
          if (!live) return r;
          const cleanImgs = (live.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
          return {
            ...r,
            productTitle: live.title || r.productTitle,
            productImage: cleanImgs[0] || live.video || r.productImage,
          };
        });
      } catch {}

      if (mounted) {
        setReels(baseReels);
      }
    };

    syncReelsAndCatalog();
    const unsub = subscribeCatalogUpdates(() => {
      syncReelsAndCatalog();
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [sectionInView, initialProducts]);

  // Scroll left/right buttons for horizontal carousel
  const scroll = (direction: "left" | "right") => {
    if (carouselRef.current) {
      const scrollAmount = 420;
      carouselRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  // Open modal player cleanly
  const openReelModal = (index: number) => {
    setProgress(0);
    setVideoError(false);
    setIsBuffering(true);
    setActiveReelIndex(index);
    setIsPlaying(true);
    setIsMuted(false);
  };

  useEffect(() => {
    if (activeReelIndex === null) return;
    const scrollY = window.scrollY;
    const prevBodyStyle = {
      position: document.body.style.position,
      top: document.body.style.top,
      left: document.body.style.left,
      right: document.body.style.right,
      width: document.body.style.width,
      overflow: document.body.style.overflow,
    };
    const prevHtmlOverflow = document.documentElement.style.overflow;

    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveReelIndex(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.position = prevBodyStyle.position;
      document.body.style.top = prevBodyStyle.top;
      document.body.style.left = prevBodyStyle.left;
      document.body.style.right = prevBodyStyle.right;
      document.body.style.width = prevBodyStyle.width;
      document.body.style.overflow = prevBodyStyle.overflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.scrollTo({ top: scrollY, behavior: "instant" as ScrollBehavior });
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeReelIndex]);

  const closeReelModal = () => {
    setActiveReelIndex(null);
    if (modalVideoRef.current) {
      modalVideoRef.current.pause();
    }
  };

  const nextReel = () => {
    if (activeReelIndex !== null) {
      const nextIdx = (activeReelIndex + 1) % reels.length;
      setProgress(0);
      setVideoError(false);
      setIsBuffering(true);
      setActiveReelIndex(nextIdx);
      setIsPlaying(true);
    }
  };

  const prevReel = () => {
    if (activeReelIndex !== null) {
      const prevIdx = (activeReelIndex - 1 + reels.length) % reels.length;
      setProgress(0);
      setVideoError(false);
      setIsBuffering(true);
      setActiveReelIndex(prevIdx);
      setIsPlaying(true);
    }
  };

  const togglePlayPause = () => {
    const video = modalVideoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      video
        .play()
        .then(() => {
          setIsPlaying(true);
        })
        .catch(() => {
          video.muted = true;
          setIsMuted(true);
          video
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        });
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    const video = modalVideoRef.current;
    if (video) {
      video.muted = nextMuted;
      if (!nextMuted && video.paused) {
        video.play().catch(() => {});
      }
    }
  };

  // Start playing newly selected reel; fall back to muted autoplay if browser blocks unmuted autoplay
  useEffect(() => {
    if (activeReelIndex === null) return;
    const video = modalVideoRef.current;
    if (!video) return;

    video.muted = isMuted;
    video.volume = volume;
    video.load();

    const p = video.play();
    if (p !== undefined) {
      p.then(() => {
        setIsPlaying(true);
        setIsBuffering(false);
      }).catch(() => {
        video.muted = true;
        setIsMuted(true);
        video
          .play()
          .then(() => {
            setIsPlaying(true);
            setIsBuffering(false);
          })
          .catch(() => {
            setIsPlaying(false);
            setIsBuffering(false);
          });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeReelIndex]);

  useEffect(() => {
    const video = modalVideoRef.current;
    if (!video) return;
    video.muted = isMuted;
    video.volume = volume;
  }, [isMuted, volume]);

  const handleTimeUpdate = () => {
    if (modalVideoRef.current) {
      const current = modalVideoRef.current.currentTime;
      const total = modalVideoRef.current.duration || 1;
      setProgress((current / total) * 100);
      setDuration(total);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    if (modalVideoRef.current) {
      const rect = e.currentTarget.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const width = rect.width;
      const newTime = (clickX / width) * modalVideoRef.current.duration;
      modalVideoRef.current.currentTime = newTime;
    }
  };

  const activeReel = activeReelIndex !== null ? reels[activeReelIndex] : null;

  return (
    <section
      ref={sectionRef}
      className={cn(
        "relative w-full bg-transparent py-16 sm:py-24 text-black overflow-hidden select-none border-t border-black/10",
        className
      )}
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 md:px-8">
        
        {/* Section Heading matching reference image: "Watch. Explore. Choose." */}
        <div className="text-center mb-12 sm:mb-16 space-y-2">
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-black font-sans">
            Watch. Explore. Choose.
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600 font-mono tracking-wider uppercase font-semibold">
            Real Customer Setups & Zero-Latency Light Shows
          </p>
        </div>

        {/* Carousel Container with Left/Right Arrows */}
        <div className="relative group/carousel">
          
          {/* Left Arrow Button */}
          <button
            type="button"
            onClick={() => scroll("left")}
            aria-label="Previous reels"
            className="absolute -left-3 sm:-left-5 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/90 hover:bg-black text-white shadow-[0_8px_25px_rgba(0,0,0,0.2)] flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer hover:scale-105"
          >
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
          </button>

          {/* Right Arrow Button */}
          <button
            type="button"
            onClick={() => scroll("right")}
            aria-label="Next reels"
            className="absolute -right-3 sm:-right-5 top-1/2 -translate-y-1/2 z-30 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/90 hover:bg-black text-white shadow-[0_8px_25px_rgba(0,0,0,0.2)] flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer hover:scale-105"
          >
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>

          {/* Horizontal Reel Cards Scroll Area */}
          <div
            ref={carouselRef}
            className="flex items-center gap-5 sm:gap-6 overflow-x-auto scrollbar-none py-4 px-2 snap-x snap-mandatory scroll-smooth"
          >
            {reels.map((reel, index) => {
              const isVisibleCard = visibleCards.includes(index);
              const isNearCard =
                sectionInView &&
                (isVisibleCard ||
                  visibleCards.some((vIdx) => Math.abs(vIdx - index) <= 1));
              const posterUrl = getReelPosterUrl(reel);
              const isVideoReady = Boolean(readyCardVideos[index]);

              return (
                <div
                  key={reel.id}
                  data-reel-index={index}
                  ref={(el) => {
                    if (el) cardRefs.current.set(index, el);
                    else cardRefs.current.delete(index);
                  }}
                  onClick={() => openReelModal(index)}
                  className="relative flex-shrink-0 w-[270px] xs:w-[290px] sm:w-[350px] md:w-[380px] lg:w-[410px] h-[480px] sm:h-[620px] md:h-[680px] rounded-2xl sm:rounded-3xl overflow-hidden bg-neutral-900 border border-black/10 shadow-[0_8px_30px_rgba(0,0,0,0.10)] cursor-pointer group hover:border-black/30 transition-transform duration-300 md:hover:-translate-y-2 snap-start"
                >
                  {/* Always render colorful crisp poster thumbnail at 0ms so slow mobile never sees black cards */}
                  {posterUrl && (
                    <img
                      src={posterUrl}
                      alt={reel.title}
                      loading={index < 3 ? "eager" : "lazy"}
                      decoding="async"
                      onError={(e) => {
                        const fallback = toLocalAssetFallback(e.currentTarget.currentSrc || e.currentTarget.src);
                        if (fallback && fallback !== e.currentTarget.src && !e.currentTarget.dataset.fallbackApplied) {
                          e.currentTarget.dataset.fallbackApplied = "1";
                          e.currentTarget.src = fallback;
                        }
                      }}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 md:group-hover:scale-105"
                    />
                  )}

                  {/* Only mount and decode visible + adjacent reel videos so mobile CPUs never choke on 13 decoders */}
                  {isNearCard && (
                    <video
                      ref={(el) => {
                        if (el) {
                          el.muted = true;
                          el.defaultMuted = true;
                          cardVideoRefs.current.set(index, el);
                        } else {
                          cardVideoRefs.current.delete(index);
                        }
                      }}
                      src={toFreeCdnAssetUrl(reel.src)}
                      poster={posterUrl}
                      preload={isVisibleCard ? "metadata" : "none"}
                      autoPlay={isVisibleCard && sectionVisible && activeReelIndex === null}
                      muted
                      loop
                      playsInline
                      onError={(e) => {
                        const fallback = toLocalAssetFallback(e.currentTarget.currentSrc || e.currentTarget.src);
                        if (fallback && fallback !== e.currentTarget.src && !e.currentTarget.dataset.fallbackApplied) {
                          e.currentTarget.dataset.fallbackApplied = "1";
                          e.currentTarget.src = fallback;
                        }
                      }}
                      onLoadedData={(e) => {
                        setReadyCardVideos((prev) => (prev[index] ? prev : { ...prev, [index]: true }));
                        if (isVisibleCard && sectionVisible && activeReelIndex === null && e.currentTarget.paused) {
                          e.currentTarget.muted = true;
                          e.currentTarget.play().catch(() => {});
                        }
                      }}
                      onPlaying={() =>
                        setReadyCardVideos((prev) => (prev[index] ? prev : { ...prev, [index]: true }))
                      }
                      className={`relative z-[1] w-full h-full object-cover transition-opacity duration-300 md:group-hover:scale-105 ${
                        isVideoReady ? "opacity-100" : "opacity-0"
                      }`}
                    />
                  )}

                  {/* Dark Vignette Overlay */}
                  <div className="absolute inset-0 z-[2] bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

                  {/* Center Circular Play Button Indicator */}
                  <div className="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/65 md:bg-black/50 md:backdrop-blur-md border border-white/40 flex items-center justify-center text-white shadow-xl md:group-hover:scale-115 group-hover:bg-white group-hover:text-black transition-all duration-300">
                      <svg className="w-6 h-6 sm:w-7 sm:h-7 fill-current ml-0.5" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </div>

      {/* ============================================================== */}
      {/* INTERACTIVE FULL-SCREEN REELS PLAYER WITH AUDIO (PORTAL TO BODY) */}
      {/* ============================================================== */}
      {activeReel &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={closeReelModal}
            style={{ zIndex: 2147483647, touchAction: "none" }}
            className="fixed inset-0 bg-black flex items-center justify-center p-2 sm:p-6 cursor-pointer overscroll-none"
          >
            {/* Close Backdrop Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeReelModal();
              }}
              aria-label="Close reel and return to page"
              className="fixed top-4 right-4 sm:top-6 sm:right-6 z-[100000] px-4 py-2.5 rounded-full bg-white text-black hover:bg-neutral-200 border-2 border-black flex items-center gap-2 text-xs sm:text-sm font-black cursor-pointer transition-all shadow-[0_8px_30px_rgba(0,0,0,0.8)] hover:scale-105 active:scale-95"
            >
              <span className="text-base font-black leading-none">✕</span>
              <span>Close</span>
            </button>

            {/* Previous Reel Navigation Button (desktop) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                prevReel();
              }}
              aria-label="Previous reel"
              className="hidden md:flex absolute left-8 top-1/2 -translate-y-1/2 z-[100000] w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>

            {/* Next Reel Navigation Button (desktop) */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                nextReel();
              }}
              aria-label="Next reel"
              className="hidden md:flex absolute right-8 top-1/2 -translate-y-1/2 z-[100000] w-12 h-12 rounded-full bg-white/10 hover:bg-white/25 border border-white/20 text-white items-center justify-center transition-colors cursor-pointer"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>

            {/* Reel Frame Container */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[420px] h-[90dvh] sm:h-[85vh] max-h-[780px] bg-black rounded-3xl overflow-hidden border border-white/20 shadow-[0_20px_70px_rgba(0,0,0,1)] flex flex-col justify-between cursor-default"
            >
            
            {/* Native Video Element */}
            <video
              ref={modalVideoRef}
              key={activeReel.src}
              src={toFreeCdnAssetUrl(activeReel.src)}
              poster={getReelPosterUrl(activeReel)}
              preload="auto"
              autoPlay
              muted={isMuted}
              playsInline
              loop
              onPlay={() => {
                setIsPlaying(true);
                setIsBuffering(false);
                setVideoError(false);
              }}
              onPause={() => setIsPlaying(false)}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onPlaying={() => {
                setIsBuffering(false);
                setVideoError(false);
                setIsPlaying(true);
              }}
              onError={(e) => {
                const fallback = toLocalAssetFallback(e.currentTarget.currentSrc || e.currentTarget.src);
                if (fallback && fallback !== e.currentTarget.src && !e.currentTarget.dataset.fallbackApplied) {
                  e.currentTarget.dataset.fallbackApplied = "1";
                  e.currentTarget.src = fallback;
                  e.currentTarget.play().catch(() => {});
                  return;
                }
                setIsBuffering(false);
                setVideoError(true);
                setIsPlaying(false);
              }}
              onTimeUpdate={handleTimeUpdate}
              onClick={togglePlayPause}
              className="absolute inset-0 w-full h-full object-contain bg-black cursor-pointer"
            />

            {/* Center Buffering / Paused / Error Overlay */}
            {(isBuffering || !isPlaying || videoError) && (
              <div
                onClick={togglePlayPause}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/25 cursor-pointer"
              >
                {videoError ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mx-6 px-5 py-4 rounded-2xl bg-black/85 border border-white/20 text-center space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-white">
                      Could not stream video inside modal.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setVideoError(false);
                        setIsBuffering(true);
                        modalVideoRef.current?.load();
                        togglePlayPause();
                      }}
                      className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-bold cursor-pointer"
                    >
                      Retry Playback
                    </button>
                  </div>
                ) : isBuffering ? (
                  <div className="w-12 h-12 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      togglePlayPause();
                    }}
                    aria-label="Play reel"
                    className="w-16 h-16 rounded-full bg-white/95 text-black flex items-center justify-center shadow-2xl hover:scale-105 transition-transform cursor-pointer"
                  >
                    <svg className="w-7 h-7 fill-current ml-1" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            {/* Top Bar with Close Button & Audio Controls */}
            <div className="relative z-20 flex items-center justify-between p-3.5 sm:p-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
              {/* Prominent Cross Button to close video and return to home page */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeReelModal();
                }}
                aria-label="Close video and return to home page"
                className="w-10 h-10 rounded-full bg-white text-black hover:bg-neutral-200 border border-black/20 flex items-center justify-center text-lg font-black transition-all active:scale-90 cursor-pointer shadow-2xl hover:scale-105"
              >
                ✕
              </button>

              {/* Sound / Unmute Button */}
              <button
                type="button"
                onClick={toggleMute}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/90 border border-white/30 text-xs font-bold text-white transition-colors cursor-pointer shadow-lg"
              >
                {isMuted ? (
                  <>
                    <svg className="w-4 h-4 text-rose-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
                    </svg>
                    <span>Tap to Unmute</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                    <span>Sound On</span>
                  </>
                )}
              </button>
            </div>

            {/* Bottom Controls, Progress Bar & Product Action Pill */}
            <div className="relative z-20 p-4 bg-gradient-to-t from-black/95 via-black/70 to-transparent space-y-3">
              
              {/* Scrub Progress Bar */}
              <div
                onClick={handleScrub}
                className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden cursor-pointer relative"
              >
                <div
                  className="h-full bg-[#963b18] transition-all duration-100 rounded-full"
                  style={{ width: `${progress}%` }}
                />
              </div>

              {/* Title & Play/Pause Button */}
              <div className="flex items-center justify-between text-white">
                <div>
                  <h3 className="text-base font-extrabold font-sans leading-tight">
                    {activeReel.title}
                  </h3>
                  <p className="text-xs text-neutral-400 font-mono">
                    LIGHTINMOTION Verified Setup
                  </p>
                </div>

                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:bg-neutral-200 transition-colors cursor-pointer"
                >
                  {isPlaying ? (
                    <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  )}
                </button>
              </div>

              {/* Clean Single "Watch on Instagram" Action Button */}
              <a
                href={
                  activeReel.instagramUrl ||
                  "https://www.instagram.com/lightinmotionofficial/"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-2xl bg-gradient-to-r from-[#833ab4] via-[#fd1d1d] to-[#fcb045] hover:opacity-95 text-white text-xs sm:text-sm font-bold tracking-wide transition-all shadow-lg cursor-pointer active:scale-[0.98]"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                </svg>
                <span>Watch on Instagram</span>
              </a>
            </div>

          </div>
        </div>,
        document.body
      )}
    </section>
  );
};

export default ReelsShowcase;
