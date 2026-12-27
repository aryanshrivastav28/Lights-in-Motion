"use client";

import React, { useMemo } from "react";
import { StoreOrder } from "@/lib/data/orders-store";
import type { LiveSessionStats } from "@/lib/data/live-sessions-store";
import {
  computeCombinedMetrics,
  formatINR,
  HISTORICAL_3M_SNAPSHOT,
} from "@/lib/data/historical-analytics";
import { TopMarketingChannelsCard } from "./TopMarketingChannelsCard";

interface GrowthViewProps {
  orders: StoreOrder[];
  liveStats?: LiveSessionStats | null;
}

export const GrowthView: React.FC<GrowthViewProps> = ({ orders, liveStats }) => {
  const m = useMemo(() => computeCombinedMetrics(orders, liveStats), [orders, liveStats]);

  const trafficSegments = useMemo(() => {
    const t = Math.max(1, m.traffic.total);
    return {
      unknownPct: ((m.traffic.unknown / t) * 100).toFixed(1),
      organicPct: ((m.traffic.organic / t) * 100).toFixed(1),
      directPct: ((m.traffic.direct / t) * 100).toFixed(1),
      paidPct: ((m.traffic.paid / t) * 100).toFixed(1),
    };
  }, [m.traffic]);

  return (
    <div className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full animate-in fade-in duration-200 text-black">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-neutral-500 font-semibold mb-1">
            <span>📈 Growth</span>
          </div>
          <h1 className="text-xl font-bold text-black">Marketing performance</h1>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-emerald-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>
              {m.activeVisitorsNow} live now • +{m.liveTrackedSessions.toLocaleString("en-IN")} live visits
            </span>
          </div>
          <div className="flex items-center gap-2 bg-white border border-neutral-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-neutral-700 shadow-2xs">
            <svg className="w-3.5 h-3.5 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="18" rx="2" strokeWidth={2} />
              <line x1="16" y1="2" x2="16" y2="6" strokeWidth={2} />
              <line x1="8" y1="2" x2="8" y2="6" strokeWidth={2} />
              <line x1="3" y1="10" x2="21" y2="10" strokeWidth={2} />
            </svg>
            <span>{m.periodLabel}</span>
          </div>
          <a
            href="#top-marketing-channels"
            className="text-xs font-bold text-[#005bd3] hover:underline px-2"
          >
            View details
          </a>
        </div>
      </div>

      {/* Sales Attributed to Marketing Card (matches Shopify 3M smooth wave curve) */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-5">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-xs font-semibold text-neutral-600 block">
              Sales attributed to marketing
            </span>
            <div className="flex items-baseline gap-2 mt-1 flex-wrap">
              <span className="text-2xl font-black text-black">
                ₹{formatINR(m.marketingSales)}
              </span>
              <span className="text-xs text-neutral-500 font-medium">
                of ₹{formatINR(m.totalSales)} total store sales
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span>↗</span>
            <span>{m.marketingSharePct}% attributed</span>
          </span>
        </div>

        {/* 3-Month Smooth Wave Curve Chart (Sep 1 – Dec 5, 2026 vs May 28 – Aug 31, 2026) */}
        <div className="pt-2">
          <div className="relative h-52 w-full">
            {/* Y-axis reference labels & horizontal gridlines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono text-neutral-400 w-12 text-right">₹40,000</span>
                <div className="flex-1 border-t border-neutral-100" />
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono text-neutral-400 w-12 text-right">₹20,000</span>
                <div className="flex-1 border-t border-neutral-100" />
              </div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-mono text-neutral-400 w-12 text-right">₹0</span>
                <div className="flex-1 border-t border-neutral-200" />
              </div>
            </div>

            {/* Smooth SVG Curve matching Sep (~₹32k) -> Oct (~₹23.5k) -> Nov (~₹42.8k) -> Dec dotted tail */}
            <div className="absolute inset-y-2 left-14 right-2">
              <svg viewBox="0 0 900 180" preserveAspectRatio="none" className="w-full h-full overflow-visible">
                {/* Flat dotted baseline for May 28 – Aug 31, 2026 */}
                <line
                  x1="0"
                  y1="172"
                  x2="900"
                  y2="172"
                  stroke="#0ea5e9"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />

                {/* Soft area fill under active curve */}
                <defs>
                  <linearGradient id="limGrowthFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M 0 42 C 130 42, 180 76, 300 76 C 430 76, 480 12, 600 12 C 720 12, 750 156, 900 164 L 900 172 L 0 172 Z"
                  fill="url(#limGrowthFill)"
                />

                {/* Solid Sep -> Oct -> Nov line */}
                <path
                  d="M 0 42 C 130 42, 180 76, 300 76 C 430 76, 480 12, 600 12"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Dotted in-progress Dec segment */}
                <path
                  d="M 600 12 C 720 12, 750 156, 900 164"
                  fill="none"
                  stroke="#0ea5e9"
                  strokeWidth="2.5"
                  strokeDasharray="2 5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          </div>

          <div className="flex justify-between text-[11px] text-neutral-500 font-medium pl-14 pr-2 mt-1">
            {HISTORICAL_3M_SNAPSHOT.monthlySeries.slice(0, 3).map((pt) => (
              <span key={pt.label}>{pt.label}</span>
            ))}
            <span>Dec 1–5</span>
          </div>
        </div>

        {/* Legend matching Shopify */}
        <div className="flex items-center justify-center gap-6 pt-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0ea5e9]" />
            <span className="text-neutral-600 font-medium">{m.periodLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0284c7] opacity-70" />
            <span className="text-neutral-500 font-medium">{m.comparisonLabel}</span>
          </div>
        </div>
      </div>

      {/* Sessions by Traffic Type & Channel Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sessions by Traffic Type */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-4">
          <h3 className="text-sm font-bold text-black">Sessions by traffic type</h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-1">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-neutral-500">
                <span className="w-2 h-2 rounded-full bg-[#0ea5e9]" />
                <span>Unknown</span>
              </div>
              <div className="font-bold text-black pl-3.5">
                {m.traffic.unknown.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-neutral-500">
                <span className="w-2 h-2 rounded-full bg-[#7c3aed]" />
                <span>Organic</span>
              </div>
              <div className="font-bold text-black pl-3.5">
                {m.traffic.organic.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-neutral-500">
                <span className="w-2 h-2 rounded-full bg-[#4f46e5]" />
                <span>Direct</span>
              </div>
              <div className="font-bold text-black pl-3.5">
                {m.traffic.direct.toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-neutral-500">
                <span className="w-2 h-2 rounded-full bg-[#d946ef]" />
                <span>Paid</span>
              </div>
              <div className="font-bold text-black pl-3.5">
                {m.traffic.paid.toLocaleString("en-IN")}
              </div>
            </div>
          </div>

          <div className="w-full h-10 rounded-lg overflow-hidden flex gap-0.5 pt-1">
            <div
              className="bg-[#0ea5e9] h-full"
              style={{ width: `${trafficSegments.unknownPct}%` }}
              title={`Unknown: ${m.traffic.unknown.toLocaleString("en-IN")}`}
            />
            <div
              className="bg-[#7c3aed] h-full"
              style={{ width: `${trafficSegments.organicPct}%` }}
              title={`Organic: ${m.traffic.organic.toLocaleString("en-IN")}`}
            />
            <div
              className="bg-[#4f46e5] h-full"
              style={{ width: `${trafficSegments.directPct}%` }}
              title={`Direct: ${m.traffic.direct.toLocaleString("en-IN")}`}
            />
            <div
              className="bg-[#d946ef] h-full"
              style={{ width: `${trafficSegments.paidPct}%` }}
              title={`Paid: ${m.traffic.paid.toLocaleString("en-IN")}`}
            />
          </div>
        </div>

        {/* Instagram Card */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <span className="text-base">📸</span>
                <span className="text-xs font-bold text-black">Instagram</span>
              </div>
              <span className="text-xs font-mono text-neutral-500">
                {m.instagram.sessions.toLocaleString("en-IN")} sessions
              </span>
            </div>

            <div className="mt-4 space-y-1">
              <div className="text-2xl font-black text-black">
                ₹{formatINR(m.instagram.sales)}
              </div>
              <p className="text-xs text-neutral-500">
                Order value for <strong className="text-black">{m.instagram.ordersCount} orders</strong> at{" "}
                <strong className="text-black">{m.instagram.conversionRate}</strong> conversion rate.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-neutral-100 flex items-center justify-between text-xs">
            <span className="text-neutral-500 font-medium">Channel Sync</span>
            <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Imported + Live
            </span>
          </div>
        </div>

        {/* Direct Card */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-neutral-100">
              <div className="flex items-center gap-2">
                <span className="text-base">🏪</span>
                <span className="text-xs font-bold text-black">Direct</span>
              </div>
              <span className="text-xs font-mono text-neutral-500">
                {m.direct.sessions.toLocaleString("en-IN")} sessions
              </span>
            </div>

            <div className="mt-4 space-y-1">
              <div className="text-2xl font-black text-black">
                ₹{formatINR(m.direct.sales)}
              </div>
              <p className="text-xs text-neutral-500">
                Order value for <strong className="text-black">{m.direct.ordersCount} orders</strong> at{" "}
                <strong className="text-black">{m.direct.conversionRate}</strong> conversion rate.
              </p>
            </div>
          </div>

          <div className="mt-6 pt-3 border-t border-neutral-100 flex items-center justify-between text-xs">
            <span className="text-neutral-500 font-medium">Traffic Source</span>
            <span className="text-neutral-700 font-bold bg-neutral-100 px-2 py-0.5 rounded-full">
              Direct / Storefront
            </span>
          </div>
        </div>
      </div>

      {/* Top Performing Marketing Channels (Full 23-Row Shopify Export) */}
      <TopMarketingChannelsCard
        channels={m.marketingChannels}
        periodLabel={m.channelsPeriodLabel}
      />

      {/* Campaign Autopilot Card */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-black">Campaign Autopilot</h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Connect channels to automatically promote your products with managed campaigns.
          </p>
        </div>
        <button
          type="button"
          onClick={() => alert("Campaign Autopilot is active and optimizing traffic channels for your store.")}
          className="bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-bold px-4 py-2 rounded-lg border border-neutral-300 transition-colors cursor-pointer shrink-0"
        >
          Get started
        </button>
      </div>

      {/* Recent Campaigns Card */}
      <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-black">Recent campaigns</h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Create campaigns to evaluate how marketing initiatives drive business goals.
          </p>
        </div>
        <button
          type="button"
          onClick={() => alert("Redirecting to Campaign Creator...")}
          className="bg-neutral-100 hover:bg-neutral-200 text-black text-xs font-bold px-4 py-2 rounded-lg border border-neutral-300 transition-colors cursor-pointer shrink-0"
        >
          Create campaign
        </button>
      </div>
    </div>
  );
};
export default GrowthView;
