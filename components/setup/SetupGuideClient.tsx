"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import type { SetupGuidesPayload, SetupMediaItem } from "@/lib/data/setup-guides-store";
import type { DetailedProduct } from "@/lib/data/product-catalog";
import { Container } from "@/components/ui/Container";

interface SetupGuideClientProps {
  initialData: SetupGuidesPayload;
  products: DetailedProduct[];
}

function MediaGalleryBlock({
  media,
  title,
  onSelectMedia,
}: {
  media: SetupMediaItem[];
  title: string;
  onSelectMedia: (item: SetupMediaItem) => void;
}) {
  if (!media || media.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-black/15 bg-[#f7f6f2]/80 px-5 py-6 text-center space-y-1.5">
        <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 font-semibold">
          Setup Photos &amp; Walkthrough Videos
        </p>
        <p className="text-xs text-neutral-600">
          Visual walkthrough media for <span className="font-semibold text-black">{title}</span> can be uploaded from Admin → Setup Guides and appears here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-mono uppercase tracking-[0.18em] text-neutral-600 font-bold">
          Setup Photos &amp; Videos ({media.length})
        </h4>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {media.map((item) => (
          <div
            key={item.id}
            onClick={() => onSelectMedia(item)}
            className="group relative rounded-xl overflow-hidden border border-black/10 bg-black/5 shadow-xs cursor-pointer hover:border-black/30 transition-all"
          >
            <div className="aspect-video w-full bg-neutral-900 relative overflow-hidden">
              {item.type === "video" ? (
                <>
                  <video
                    src={item.url}
                    controls
                    playsInline
                    preload="metadata"
                    onClick={(e) => e.stopPropagation()}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-mono uppercase tracking-wider pointer-events-none">
                    Video
                  </span>
                </>
              ) : (
                <>
                  <img
                    src={item.url}
                    alt={item.caption || `${title} setup visual`}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-mono uppercase tracking-wider">
                    Photo
                  </span>
                </>
              )}
            </div>
            {item.caption && (
              <div className="px-3.5 py-2.5 bg-white/95 border-t border-black/5">
                <p className="text-xs font-medium text-neutral-800">{item.caption}</p>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export const SetupGuideClient: React.FC<SetupGuideClientProps> = ({
  initialData,
  products,
}) => {
  const [data, setData] = useState<SetupGuidesPayload>(initialData);
  const [lightboxItem, setLightboxItem] = useState<SetupMediaItem | null>(null);

  useEffect(() => {
    const syncChannel =
      typeof window !== "undefined" && "BroadcastChannel" in window
        ? new BroadcastChannel("lim_setup_guides_sync")
        : null;

    const refresh = async () => {
      try {
        const res = await fetch("/api/setup-guides", { cache: "no-store" });
        const json = await res.json();
        if (json?.success && json.data) {
          setData(json.data);
        }
      } catch {}
    };

    if (syncChannel) {
      syncChannel.onmessage = () => refresh();
    }
    return () => {
      syncChannel?.close();
    };
  }, []);

  const orderedGuides = products
    .map((prod) => ({
      product: prod,
      guide: data.productGuides[prod.id] || data.productGuides[prod.slug],
    }))
    .filter((entry) => Boolean(entry.guide));

  return (
    <div className="w-full pt-24 sm:pt-28 pb-20 text-black min-h-screen">
      <Container size="wide">
        {/* Hero Header */}
        <div className="max-w-4xl mx-auto text-center space-y-4 mb-12 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-mono uppercase tracking-widest text-neutral-800 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            Official Setup &amp; Calibration Guide
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-black leading-[1.06]">
            Setup Guide for Every LIGHTINMOTION Product
          </h1>
          <p className="text-sm sm:text-base text-neutral-700 max-w-2xl mx-auto leading-relaxed font-medium">
            Start with the universal 2.4 GHz Wi-Fi (<code className="px-1.5 py-0.5 rounded bg-black/10 text-black font-mono text-xs">WLED-AP</code> / <code className="px-1.5 py-0.5 rounded bg-black/10 text-black font-mono text-xs">wled1234</code>) and App Layout steps below, then follow the step-by-step hardware walkthrough for your device.
          </p>

          {/* Quick Jump Product Pills */}
          <div className="pt-4 flex flex-wrap items-center justify-center gap-2">
            <a
              href="#common-wifi-app"
              className="px-3.5 py-1.5 rounded-full bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
            >
              1. Wi-Fi &amp; App Setup (All Products)
            </a>
            {orderedGuides.map(({ product, guide }) => (
              <a
                key={guide!.id}
                href={`#guide-${guide!.id}`}
                className="px-3.5 py-1.5 rounded-full bg-white/85 border border-black/15 text-xs font-semibold text-black hover:bg-white hover:border-black/40 transition-colors shadow-2xs"
              >
                {guide!.title || product.title}
              </a>
            ))}
          </div>
        </div>

        {/* SECTION 1: COMMON WI-FI & APP SETUP (Applies to All Products) */}
        <section
          id="common-wifi-app"
          className="scroll-mt-24 rounded-3xl bg-white/90 border border-black/12 shadow-[0_12px_40px_rgba(0,0,0,0.06)] p-6 sm:p-10 mb-14 space-y-8"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-black/10 pb-6">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-500 font-bold">
                READ THIS FIRST • COMMON SETUP FOR EVERY LIGHTINMOTION DEVICE
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-black mt-1">
                Common Wi-Fi (WLED) &amp; App Layout Setup
              </h2>
            </div>
            <a
              href="https://app.lightinmotionofficial.com/#downloads"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-black text-white text-xs font-bold tracking-wide hover:bg-neutral-800 transition-colors shrink-0"
            >
              Download LIGHTINMOTION App ↗
            </a>
          </div>

          {/* Highlight Callout Box */}
          <div className="rounded-2xl bg-amber-50/90 border border-amber-300/70 px-5 py-4 flex items-start gap-3">
            <span className="text-lg leading-none mt-0.5">📶</span>
            <div className="text-xs sm:text-sm text-amber-950 leading-relaxed space-y-1">
              <p className="font-bold">
                Quick Wi-Fi Credentials: Network <code className="px-1.5 py-0.5 rounded bg-amber-200/70 font-mono font-bold">WLED-AP</code> • Password <code className="px-1.5 py-0.5 rounded bg-amber-200/70 font-mono font-bold">wled1234</code>
              </p>
              <p>{data.commonNote}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Part A: WLED Wi-Fi Connection */}
            <div className="rounded-2xl bg-[#f9f8f6] border border-black/10 p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-black text-white text-xs font-black flex items-center justify-center">
                  A
                </span>
                <h3 className="text-lg font-extrabold text-black">
                  Step-by-Step Wi-Fi Setup (WLED)
                </h3>
              </div>

              <ol className="space-y-4">
                {data.commonWifiSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-3.5">
                    <span className="w-6 h-6 rounded-full bg-white border border-black/20 text-black text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-black">{step.title}</p>
                      <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Part B: LIGHTINMOTION App Basic Setup & Layout */}
            <div className="rounded-2xl bg-[#f9f8f6] border border-black/10 p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-black text-white text-xs font-black flex items-center justify-center">
                  B
                </span>
                <h3 className="text-lg font-extrabold text-black">
                  App Connection &amp; Layout Setup
                </h3>
              </div>

              <ol className="space-y-4">
                {data.commonAppSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-3.5">
                    <span className="w-6 h-6 rounded-full bg-white border border-black/20 text-black text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-black">{step.title}</p>
                      <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Common Uploaded Setup Videos & Photos */}
          <MediaGalleryBlock
            media={data.commonMedia}
            title="Common Wi-Fi & App Setup"
            onSelectMedia={setLightboxItem}
          />
        </section>

        {/* SECTION 2: PRODUCT-BY-PRODUCT STEP-BY-STEP SETUP GUIDES */}
        <div className="space-y-10">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono uppercase tracking-[0.2em] text-neutral-600 font-bold">
              PRODUCT WALKTHROUGHS
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-black">
              Step-by-Step Setup by Product
            </h2>
          </div>

          {orderedGuides.map(({ product, guide }, pIdx) => {
            const g = guide!;
            const thumb = (product.images && product.images[0]) || "/logo.png";

            return (
              <article
                key={g.id}
                id={`guide-${g.id}`}
                className="scroll-mt-24 rounded-3xl bg-white/90 border border-black/10 shadow-[0_8px_30px_rgba(0,0,0,0.05)] p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/10 pb-5">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-neutral-100 border border-black/10 shrink-0">
                      <img
                        src={thumb}
                        alt={g.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-mono uppercase tracking-widest text-neutral-500 font-bold">
                        Product {String(pIdx + 1).padStart(2, "0")} • {product.category}
                      </span>
                      <h3 className="text-xl sm:text-2xl font-black text-black">
                        {g.title}
                      </h3>
                      {g.subtitle && (
                        <p className="text-xs sm:text-sm text-neutral-600 font-medium">
                          {g.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  <Link
                    href={`/products/${product.slug}`}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-black/5 hover:bg-black hover:text-white border border-black/15 text-xs font-bold text-black transition-colors shrink-0"
                  >
                    View Product →
                  </Link>
                </div>

                {/* Step Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {g.steps.map((step, sIdx) => (
                    <div
                      key={sIdx}
                      className="rounded-2xl bg-[#f9f8f6] border border-black/8 p-5 space-y-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-6 h-6 rounded-full bg-black text-white text-xs font-black flex items-center justify-center shrink-0">
                          {sIdx + 1}
                        </span>
                        <h4 className="text-sm sm:text-base font-bold text-black">
                          {step.title}
                        </h4>
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed pl-8">
                        {step.description}
                      </p>
                    </div>
                  ))}
                </div>

                {g.tip && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-950 flex items-start gap-2.5">
                    <span className="font-bold shrink-0">Pro Tip:</span>
                    <span>{g.tip}</span>
                  </div>
                )}

                {/* Product Setup Videos & Images from Admin Panel */}
                <MediaGalleryBlock
                  media={g.media}
                  title={g.title}
                  onSelectMedia={setLightboxItem}
                />
              </article>
            );
          })}
        </div>
      </Container>

      {/* Photo Lightbox */}
      {lightboxItem && lightboxItem.type === "image" && (
        <div
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            className="fixed top-5 right-5 px-4 py-2 rounded-full bg-white text-black text-xs font-black shadow-xl"
          >
            ✕ Close
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[85vh] flex flex-col items-center gap-3 cursor-default"
          >
            <img
              src={lightboxItem.url}
              alt={lightboxItem.caption || "Setup photo"}
              className="max-w-full max-h-[75vh] object-contain rounded-xl shadow-2xl"
            />
            {lightboxItem.caption && (
              <p className="text-sm text-white font-medium text-center">
                {lightboxItem.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
