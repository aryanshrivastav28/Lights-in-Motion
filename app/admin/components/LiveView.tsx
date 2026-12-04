"use client";

import React, { useState, useEffect, useMemo } from "react";
import { StoreOrder } from "@/lib/data/orders-store";
import type { LiveSessionStats } from "@/lib/data/live-sessions-store";
import { computeCombinedMetrics, formatINR } from "@/lib/data/historical-analytics";

interface LiveViewProps {
  orders: StoreOrder[];
  liveStats?: LiveSessionStats | null;
}

export const LiveView: React.FC<LiveViewProps> = ({ orders, liveStats: initialStats }) => {
  const [liveStats, setLiveStats] = useState<LiveSessionStats | null>(initialStats || null);
  const [locationQuery, setLocationQuery] = useState("");

  useEffect(() => {
    if (initialStats) setLiveStats(initialStats);
  }, [initialStats]);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch("/api/analytics/session", { cache: "no-store" });
        const json = await res.json();
        if (active && json?.success && json.stats) {
          setLiveStats(json.stats);
        }
      } catch {}
    };
    poll();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        poll();
      }
    }, 30000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const combined = useMemo(
    () => computeCombinedMetrics(orders, liveStats),
    [orders, liveStats]
  );

  const liveVisitors = liveStats?.activeVisitorsNow || 0;
  const liveTrackedSessions = liveStats?.totalTrackedSessions || 0;
  const todaySessions = liveStats?.todaySessions || 0;
  const activeCarts = liveStats?.activeCarts || 0;
  const checkingOut = liveStats?.checkingOutNow || 0;

  const locations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const raw =
      liveStats && liveStats.topLocations.length > 0
        ? liveStats.topLocations
        : [];
    const filtered = q ? raw.filter((l) => l.name.toLowerCase().includes(q)) : raw;
    const maxCount = Math.max(1, ...filtered.map((l) => l.count));
    return { items: filtered, maxCount };
  }, [liveStats, locationQuery]);

  return (
    <div className="relative w-full min-h-[calc(100vh-56px)] bg-[#f4f4f4] text-black overflow-hidden flex flex-col font-sans select-none">
      {/* Top Floating Controls Bar */}
      <div className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-2.5 bg-white/90 backdrop-blur-md px-3.5 py-2 rounded-xl border border-neutral-300 shadow-sm">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
          <span className="text-xs font-bold text-black uppercase tracking-wider">Live View</span>
          <span className="text-neutral-300">•</span>
          <span className="text-xs text-neutral-600 font-medium">
            {liveVisitors} active right now • {liveTrackedSessions.toLocaleString("en-IN")} live site visits tracked
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => setLocationQuery(e.target.value)}
              placeholder="Search location..."
              className="w-full text-xs bg-white/90 backdrop-blur-md border border-neutral-300 rounded-xl pl-8 pr-3 py-2 outline-none focus:border-black text-black shadow-sm"
            />
            <svg className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" strokeWidth={2} />
              <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth={2} />
            </svg>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="flex-1 relative flex flex-col lg:flex-row overflow-hidden">
        {/* Left Telemetry HUD Cards */}
        <div className="w-full lg:w-[420px] p-4 sm:p-6 space-y-4 z-20 overflow-y-auto max-h-[85vh]">
          {/* Top 4 Real-Time Metrics Tiles */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs">
              <span className="text-[11px] font-medium text-neutral-500 block">Visitors right now</span>
              <div className="text-2xl font-black text-black mt-1 flex items-baseline gap-2">
                <span>{liveVisitors}</span>
                {liveVisitors > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                )}
              </div>
              <span className="text-[10px] text-neutral-400">Active in last 3 mins</span>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs">
              <span className="text-[11px] font-medium text-neutral-500 block">Live sessions (site)</span>
              <div className="text-2xl font-black text-black mt-1">
                {liveTrackedSessions.toLocaleString("en-IN")}
              </div>
              <span className="text-[10px] text-neutral-400">{todaySessions} in last 24h</span>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs">
              <span className="text-[11px] font-medium text-neutral-500 block">Total sessions</span>
              <div className="text-2xl font-black text-black mt-1">
                {combined.sessions.toLocaleString("en-IN")}
              </div>
              <span className="text-[10px] text-neutral-400">3M import + live visits</span>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs">
              <span className="text-[11px] font-medium text-neutral-500 block">Total sales</span>
              <div className="text-xl font-black text-black mt-1">
                ₹{formatINR(combined.totalSales)}
              </div>
              <span className="text-[10px] text-neutral-400">{combined.totalOrdersCount} orders</span>
            </div>
          </div>

          {/* Real Customer Behavior Funnel Card */}
          <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs space-y-3">
            <span className="text-xs font-bold text-neutral-700 block">Real-time customer behavior</span>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">Active carts</span>
                <span className="text-base font-black text-black mt-0.5 block">{activeCarts}</span>
              </div>
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">Checking out</span>
                <span className="text-base font-black text-black mt-0.5 block">{checkingOut}</span>
              </div>
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">Purchased</span>
                <span className="text-base font-black text-emerald-600 mt-0.5 block">
                  {orders.length}
                </span>
              </div>
            </div>
          </div>

          {/* Real Sessions by Location Card */}
          <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-700 block">Live sessions by location</span>
              <span className="text-[10px] text-neutral-400">
                {liveStats?.totalPageViews || 0} page views
              </span>
            </div>
            {locations.items.length === 0 ? (
              <div className="py-5 text-center text-xs text-neutral-400">
                Waiting for live storefront visitors...
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                {locations.items.map((loc, idx) => {
                  const pct = Math.round((loc.count / locations.maxCount) * 100);
                  return (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-medium text-neutral-700">
                        <span className="truncate max-w-[230px]">{loc.name}</span>
                        <span className="font-bold text-black">{loc.count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                        <div className="h-full bg-[#00a2ff] rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Live Visits Feed */}
          <div className="bg-white/95 backdrop-blur-md p-4 rounded-2xl border border-neutral-200 shadow-xs space-y-3">
            <span className="text-xs font-bold text-neutral-700 block">Recent real visits</span>
            {!liveStats || liveStats.recentVisits.length === 0 ? (
              <div className="py-5 text-center text-xs text-neutral-400">
                Visit your live website to record real-time sessions here.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {liveStats.recentVisits.slice(0, 8).map((v) => (
                  <div
                    key={v.sessionId}
                    className="flex items-center justify-between gap-2 text-[11px] p-2 rounded-lg bg-neutral-50 border border-neutral-100"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-black truncate">
                        {v.path} • <span className="text-neutral-500">{v.channel}</span>
                      </div>
                      <div className="text-[10px] text-neutral-500 truncate">
                        {v.location} • {v.isMobile ? "Mobile" : "Desktop"} • {v.pageViews} pv
                      </div>
                    </div>
                    <span className="text-[10px] text-neutral-400 shrink-0">
                      {new Date(v.lastSeen).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Central Interactive Vector Map */}
        <div className="flex-1 relative flex items-center justify-center p-4 sm:p-8 min-h-[400px]">
          <svg
            className="w-full h-full max-h-[700px] text-neutral-300/80 drop-shadow-sm"
            viewBox="0 0 1000 500"
            fill="currentColor"
          >
            <path d="M150,120 Q180,90 220,110 T280,160 T250,220 T190,260 T140,200 Z" fill="#e0e0e0" />
            <path d="M220,280 Q250,300 270,360 T240,440 T200,420 T190,340 Z" fill="#e0e0e0" />
            <path d="M480,90 Q520,70 560,90 T600,140 T540,180 T480,140 Z" fill="#e0e0e0" />
            <path d="M480,190 Q540,200 560,260 T540,360 T480,380 T460,280 Z" fill="#e0e0e0" />
            <path d="M620,80 Q750,70 850,120 T900,220 T800,260 T680,200 Z" fill="#e0e0e0" />
            <path d="M680,200 Q710,180 730,220 T720,290 T690,320 T670,260 Z" fill="#d2d2d2" />
            <path d="M800,320 Q860,310 880,360 T840,420 T780,390 Z" fill="#e0e0e0" />

            {liveVisitors > 0 && (
              <g transform="translate(695, 275)">
                <circle r="18" fill="rgba(16, 185, 129, 0.25)" className="animate-ping" />
                <circle r="8" fill="rgba(16, 185, 129, 0.5)" />
                <circle r="4" fill="#059669" />
              </g>
            )}
            {orders.length > 0 && (
              <g transform="translate(690, 245)">
                <circle r="12" fill="rgba(121, 40, 202, 0.2)" className="animate-ping" />
                <circle r="3" fill="#7928ca" />
              </g>
            )}
          </svg>

          <div className="absolute bottom-6 right-6 z-20 bg-white/90 backdrop-blur-md px-4 py-2.5 rounded-xl border border-neutral-200 shadow-sm flex items-center gap-5 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7928ca]" />
              <span className="text-neutral-600">Orders ({orders.length} live)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              <span className="text-neutral-600">Visitors right now ({liveVisitors})</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default LiveView;
