"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { StoreOrder } from "@/lib/data/orders-store";
import type { LiveSessionStats } from "@/lib/data/live-sessions-store";
import { computeCombinedMetrics, formatINR } from "@/lib/data/historical-analytics";
import { searchLocalGeoPoint } from "@/lib/data/geo-coords";
import { captureAndStoreBrowserGps } from "@/components/analytics/SessionTracker";
import type {
  FlyTarget,
  MapProjectionMode,
  MapThemeMode,
} from "./LiveEarthMap";

const LiveEarthMap = dynamic(() => import("./LiveEarthMap"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-[#060c18] text-white/70 text-xs font-medium">
      Loading 3D Earth Globe...
    </div>
  ),
});

interface LiveViewProps {
  orders: StoreOrder[];
  liveStats?: LiveSessionStats | null;
}

export const LiveView: React.FC<LiveViewProps> = ({
  orders,
  liveStats: initialStats,
}) => {
  const [liveStats, setLiveStats] = useState<LiveSessionStats | null>(
    initialStats || null
  );
  const [locationQuery, setLocationQuery] = useState("");
  const [themeMode, setThemeMode] = useState<MapThemeMode>("earth");
  const [projectionMode, setProjectionMode] =
    useState<MapProjectionMode>("globe");
  const [autoSpin, setAutoSpin] = useState(true);
  const [showHud, setShowHud] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number>(() => Date.now());
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [deviceGpsState, setDeviceGpsState] = useState<"idle" | "granted" | "loading" | "denied">("idle");

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      if ("permissions" in navigator) {
        navigator.permissions.query({ name: "geolocation" }).then((perm) => {
          if (perm.state === "granted") setDeviceGpsState("granted");
          else if (perm.state === "denied") setDeviceGpsState("denied");
        }).catch(() => {});
      }
    } catch {}
  }, []);

  const handleEnableDeviceGps = async () => {
    setDeviceGpsState("loading");
    const gps = await captureAndStoreBrowserGps();
    if (gps && typeof gps.exactLat === "number" && typeof gps.exactLng === "number") {
      setDeviceGpsState("granted");
      handleFlyTo(gps.exactLat, gps.exactLng, 13.2, gps.exactCity || "Exact GPS");
      fetchLatest();
    } else {
      setDeviceGpsState("denied");
    }
  };

  useEffect(() => {
    if (initialStats) setLiveStats(initialStats);
  }, [initialStats]);

  // Real-time 10-second polling while admin Live View is visible
  const fetchLatest = async () => {
    try {
      const res = await fetch("/api/analytics/session", { cache: "no-store" });
      const json = await res.json();
      if (json?.success && json.stats) {
        setLiveStats(json.stats);
        setLastUpdatedAt(Date.now());
      }
    } catch {}
  };

  useEffect(() => {
    fetchLatest();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLatest();
      }
    }, 10_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && rootRef.current) {
        await rootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}
  };

  const combined = useMemo(
    () => computeCombinedMetrics(orders, liveStats),
    [orders, liveStats]
  );

  const liveVisitors = liveStats?.activeVisitorsNow || 0;
  const liveTrackedSessions = liveStats?.totalTrackedSessions || 0;
  const todaySessions = liveStats?.todaySessions || 0;
  const activeCarts = liveStats?.activeCarts || 0;
  const checkingOut = liveStats?.checkingOutNow || 0;
  const visitorMarkers = liveStats?.liveMarkers || [];

  const locations = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    const raw =
      liveStats && liveStats.topLocations.length > 0
        ? liveStats.topLocations
        : [];
    const filtered = q
      ? raw.filter((l) => l.name.toLowerCase().includes(q))
      : raw;
    const maxCount = Math.max(1, ...filtered.map((l) => l.count));
    return { items: filtered, maxCount };
  }, [liveStats, locationQuery]);

  const handleFlyTo = (lat: number, lng: number, zoom = 6.4, label?: string) => {
    setAutoSpin(false);
    setFlyTarget({ lat, lng, zoom, label, ts: Date.now() });
  };

  const handleLocationSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = locationQuery.trim();
    if (!q) return;
    setSearchError(null);

    const localHit = searchLocalGeoPoint(q);
    if (localHit) {
      handleFlyTo(localHit.lat, localHit.lng, 6.2, localHit.label);
      return;
    }

    setSearchBusy(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
      );
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const lat = Number(data[0].lat);
        const lon = Number(data[0].lon);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          handleFlyTo(lat, lon, 7.2, data[0].display_name);
          setSearchBusy(false);
          return;
        }
      }
      setSearchError(`Location "${q}" not found`);
    } catch {
      setSearchError("Could not look up location");
    } finally {
      setSearchBusy(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative w-full h-[calc(100vh-56px)] min-h-[640px] bg-[#060c18] overflow-hidden font-sans select-none"
    >
      {/* Full-Bleed Google-Earth 3D Globe / Shopify Map */}
      <div className="absolute inset-0 z-0">
        <LiveEarthMap
          visitorMarkers={visitorMarkers}
          orders={orders}
          themeMode={themeMode}
          projectionMode={projectionMode}
          autoSpin={autoSpin}
          flyTarget={flyTarget}
          onUserInteract={() => setAutoSpin(false)}
        />
      </div>

      {/* Top Floating Bar (Shopify Live View style) */}
      <div className="absolute top-3 left-3 right-3 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Top-left Status Badge */}
        <div className="pointer-events-auto flex items-center gap-2 bg-white/92 backdrop-blur-md px-3.5 py-2 rounded-xl border border-neutral-200/80 shadow-md">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <span className="text-xs font-bold text-[#1a1a1a]">Live View</span>
          <span className="text-neutral-300">•</span>
          <span className="text-[11px] font-medium text-neutral-600">
            {liveVisitors} right now • Updated{" "}
            {new Date(lastUpdatedAt).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
          <button
            type="button"
            onClick={fetchLatest}
            className="ml-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-neutral-100 hover:bg-neutral-200 text-neutral-700 cursor-pointer transition-colors"
            title="Refresh live data"
          >
            Refresh
          </button>
        </div>

        {/* Top-right Search & Google Earth / Shopify Map Mode Switcher */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          <form onSubmit={handleLocationSearchSubmit} className="relative">
            <input
              type="text"
              value={locationQuery}
              onChange={(e) => {
                setLocationQuery(e.target.value);
                if (searchError) setSearchError(null);
              }}
              placeholder="Search location (e.g. Mumbai, London)..."
              className="w-56 sm:w-64 text-xs bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl pl-8 pr-14 py-2 outline-none focus:border-black text-black shadow-md"
            />
            <svg
              className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <circle cx="11" cy="11" r="8" strokeWidth={2} />
              <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth={2} />
            </svg>
            <button
              type="submit"
              disabled={searchBusy}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-neutral-900 text-white text-[10px] font-semibold hover:bg-black cursor-pointer disabled:opacity-50"
            >
              {searchBusy ? "..." : "Go"}
            </button>
            {searchError && (
              <div className="absolute top-full mt-1 left-0 bg-red-600 text-white text-[10px] px-2.5 py-1 rounded-lg shadow-md">
                {searchError}
              </div>
            )}
          </form>

          {/* Basemap Style Toggle (Google Earth Satellite vs Shopify Clean Map) */}
          <div className="flex items-center bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl p-0.5 shadow-md text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setThemeMode("earth")}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                themeMode === "earth"
                  ? "bg-neutral-900 text-white shadow-xs"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              3D Earth
            </button>
            <button
              type="button"
              onClick={() => setThemeMode("clean")}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                themeMode === "clean"
                  ? "bg-neutral-900 text-white shadow-xs"
                  : "text-neutral-600 hover:text-black"
              }`}
            >
              Light Map
            </button>
          </div>

          {/* 3D Globe vs 2D Flat Map Toggle */}
          <button
            type="button"
            onClick={() =>
              setProjectionMode((p) => (p === "globe" ? "mercator" : "globe"))
            }
            className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-neutral-800 hover:bg-white shadow-md cursor-pointer"
            title="Switch 3D Globe / 2D Flat Map"
          >
            {projectionMode === "globe" ? "Globe 3D" : "Flat 2D"}
          </button>

          {/* Auto-Rotate Toggle */}
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className={`backdrop-blur-md border rounded-xl px-2.5 py-2 text-[11px] font-semibold shadow-md cursor-pointer transition-colors ${
              autoSpin
                ? "bg-emerald-600 border-emerald-500 text-white"
                : "bg-white/95 border-neutral-200 text-neutral-700 hover:bg-white"
            }`}
            title="Toggle Earth auto-rotation"
          >
            {autoSpin ? "Spin: ON" : "Spin: OFF"}
          </button>

          {/* Hide/Show Cards & Fullscreen */}
          <button
            type="button"
            onClick={() => setShowHud((s) => !s)}
            className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl px-2.5 py-2 text-[11px] font-semibold text-neutral-800 hover:bg-white shadow-md cursor-pointer"
            title="Show or hide side telemetry cards"
          >
            {showHud ? "Hide HUD" : "Show HUD"}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl w-8 h-8 flex items-center justify-center text-xs font-bold text-neutral-800 hover:bg-white shadow-md cursor-pointer"
            title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          >
            {isFullscreen ? "⤢" : "⛶"}
          </button>
        </div>
      </div>

      {/* Left Floating Shopify-Style Telemetry Cards */}
      {showHud && (
        <div className="absolute top-16 left-3 bottom-3 w-[340px] sm:w-[375px] max-w-[calc(100vw-24px)] z-20 overflow-y-auto pr-1 space-y-2.5 pointer-events-auto">
          {/* Top 4 KPI Tiles matching Shopify Live View */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md">
              <span className="text-[11px] font-medium text-neutral-500 block">
                Visitors right now
              </span>
              <div className="text-2xl font-black text-black mt-1 flex items-center gap-2">
                <span>{liveVisitors}</span>
                {liveVisitors > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                )}
              </div>
              <span className="text-[10px] text-neutral-400 block">
                Active in last 3 mins
              </span>
              {visitorMarkers.filter((v) => v.isLiveNow).length > 0 && (
                <div className="mt-2 pt-2 border-t border-neutral-100 space-y-1">
                  {visitorMarkers
                    .filter((v) => v.isLiveNow)
                    .slice(0, 4)
                    .map((v) => {
                      const zoomLevel = v.geoSource === "gps" ? 13.2 : 8.5;
                      const badge =
                        v.geoSource === "gps"
                          ? "GPS"
                          : v.geoSource === "checkout"
                            ? "City"
                            : "ISP";
                      return (
                        <button
                          key={v.sessionId}
                          type="button"
                          onClick={() =>
                            handleFlyTo(v.lat, v.lng, zoomLevel, v.location)
                          }
                          className="w-full text-left flex items-center justify-between gap-1 text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 bg-emerald-50/70 hover:bg-emerald-100/80 px-1.5 py-0.5 rounded-md cursor-pointer transition-colors"
                          title={
                            v.geoSource === "gps"
                              ? `Exact GPS location: ${v.location}`
                              : `ISP/Checkout location: ${v.location} (IP routing can map to nearby telecom gateway)`
                          }
                        >
                          <span className="truncate">{v.location}</span>
                          <span className="shrink-0 text-[9px] text-emerald-600">
                            {badge} →
                          </span>
                        </button>
                      );
                    })}
                </div>
              )}
              <button
                type="button"
                onClick={handleEnableDeviceGps}
                disabled={deviceGpsState === "loading"}
                className="mt-2 w-full text-left text-[9.5px] font-semibold px-2 py-1 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 cursor-pointer transition-colors"
                title="Share exact browser GPS on this device so storefront visits show your street/town instead of your ISP gateway (e.g. Karnal)"
              >
                {deviceGpsState === "loading"
                  ? "Getting exact GPS..."
                  : deviceGpsState === "granted"
                    ? "✓ Exact GPS active on this browser"
                    : deviceGpsState === "denied"
                      ? "GPS blocked in browser site settings"
                      : "📍 Use Exact GPS on this device"}
              </button>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md">
              <span className="text-[11px] font-medium text-neutral-500 block">
                Total sales
              </span>
              <div className="text-xl font-black text-black mt-1">
                ₹{formatINR(combined.totalSales)}
              </div>
              <span className="text-[10px] text-neutral-400">
                All tracked sales
              </span>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md">
              <span className="text-[11px] font-medium text-neutral-500 block">
                Sessions
              </span>
              <div className="text-2xl font-black text-black mt-1">
                {combined.sessions.toLocaleString("en-IN")}
              </div>
              <span className="text-[10px] text-neutral-400">
                {liveTrackedSessions} live • {todaySessions} today
              </span>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md">
              <span className="text-[11px] font-medium text-neutral-500 block">
                Orders
              </span>
              <div className="text-2xl font-black text-black mt-1">
                {combined.totalOrdersCount}
              </div>
              <span className="text-[10px] text-neutral-400">
                {orders.length} recent live orders
              </span>
            </div>
          </div>

          {/* Customer Behavior Funnel */}
          <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md space-y-2.5">
            <span className="text-xs font-bold text-neutral-800 block">
              Customer behavior
            </span>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">
                  Active carts
                </span>
                <span className="text-base font-black text-black mt-0.5 block">
                  {activeCarts}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">
                  Checking out
                </span>
                <span className="text-base font-black text-amber-600 mt-0.5 block">
                  {checkingOut}
                </span>
              </div>
              <div className="p-2 rounded-xl bg-neutral-50 border border-neutral-100">
                <span className="text-[10px] text-neutral-500 block">
                  Purchased
                </span>
                <span className="text-base font-black text-emerald-600 mt-0.5 block">
                  {orders.length}
                </span>
              </div>
            </div>
          </div>

          {/* Sessions by Location (Clickable to fly on globe) */}
          <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-800 block">
                Sessions by location
              </span>
              <span className="text-[10px] text-neutral-400">
                Click city to zoom
              </span>
            </div>
            {locations.items.length === 0 ? (
              <div className="py-4 text-center text-xs text-neutral-400">
                Waiting for live storefront visitors...
              </div>
            ) : (
              <div className="space-y-2">
                {locations.items.map((loc, idx) => {
                  const pct = Math.round(
                    (loc.count / locations.maxCount) * 100
                  );
                  const canFly =
                    typeof loc.lat === "number" && typeof loc.lng === "number";
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!canFly}
                      onClick={() => {
                        if (canFly) {
                          handleFlyTo(loc.lat!, loc.lng!, 7.5, loc.name);
                        }
                      }}
                      className={`w-full text-left space-y-1 p-1.5 rounded-lg transition-colors ${
                        canFly
                          ? "hover:bg-sky-50/70 cursor-pointer"
                          : "cursor-default"
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-medium text-neutral-700">
                        <span className="truncate max-w-[235px]">
                          {loc.name}
                        </span>
                        <span className="font-bold text-black">{loc.count}</span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className="h-full bg-[#00a2ff] rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Live & Recent Visitors Stream (Clickable to fly right to user) */}
          <div className="bg-white/95 backdrop-blur-md p-3.5 rounded-2xl border border-neutral-200/80 shadow-md space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-neutral-800 block">
                Live visitor feed
              </span>
              <span className="text-[10px] text-neutral-400">
                {liveStats?.totalPageViews || 0} page views
              </span>
            </div>

            {!liveStats || liveStats.recentVisits.length === 0 ? (
              <div className="py-4 text-center text-xs text-neutral-400">
                Open your store in a tab to watch live visitors appear here.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {liveStats.recentVisits.slice(0, 12).map((v) => {
                  const canFly =
                    typeof v.lat === "number" && typeof v.lng === "number";
                  const zoomLevel = v.geoSource === "gps" ? 13.2 : 8.5;
                  const precisionTag =
                    v.geoSource === "gps"
                      ? "Exact GPS"
                      : v.geoSource === "checkout"
                        ? "Checkout City"
                        : "ISP Approx";
                  return (
                    <button
                      key={v.sessionId}
                      type="button"
                      disabled={!canFly}
                      onClick={() => {
                        if (canFly) {
                          handleFlyTo(v.lat!, v.lng!, zoomLevel, v.location);
                        }
                      }}
                      className={`w-full text-left flex items-center justify-between gap-2 text-[11px] p-2 rounded-xl border transition-colors ${
                        v.isLiveNow
                          ? "bg-emerald-50/70 border-emerald-200/80 hover:bg-emerald-100/70"
                          : "bg-neutral-50 border-neutral-100 hover:bg-neutral-100"
                      } ${canFly ? "cursor-pointer" : "cursor-default"}`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-black truncate flex items-center gap-1.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              v.isLiveNow ? "bg-emerald-500" : "bg-sky-400"
                            }`}
                          />
                          <span className="truncate">{v.path}</span>
                          <span className="text-neutral-400 font-normal">
                            • {v.channel}
                          </span>
                        </div>
                        <div className="text-[10px] text-neutral-500 truncate pl-3">
                          {v.location} ({precisionTag}) • {v.isMobile ? "Mobile" : "Desktop"} •{" "}
                          {v.pageViews} pv
                          {v.inCheckout
                            ? " • Checking out"
                            : v.inCart
                              ? " • In cart"
                              : ""}
                        </div>
                      </div>
                      <span className="text-[10px] text-neutral-400 shrink-0">
                        {new Date(v.lastSeen).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom-right Legend Pill matching Shopify Screenshot */}
      <div className="absolute bottom-4 right-4 z-20 bg-white/95 backdrop-blur-md px-4 py-2 rounded-xl border border-neutral-200 shadow-md flex items-center gap-4 text-xs font-semibold">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#7928ca]" />
          <span className="text-neutral-700">Orders ({orders.length})</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[#06d6a0]" />
          <span className="text-neutral-700">
            Visitors right now ({liveVisitors})
          </span>
        </div>
      </div>
    </div>
  );
};

export default LiveView;
