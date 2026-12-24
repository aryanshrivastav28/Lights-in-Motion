"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  Marker as MapMarker,
  Popup as MapPopup,
  AttributionControl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LiveMapMarker } from "@/lib/data/live-sessions-store";
import { StoreOrder } from "@/lib/data/orders-store";
import { resolveGeoCoords, spreadCoLocatedCoord } from "@/lib/data/geo-coords";
import { formatINR } from "@/lib/data/historical-analytics";

export type MapThemeMode = "earth" | "clean";
export type MapProjectionMode = "globe" | "mercator";

export interface FlyTarget {
  lat: number;
  lng: number;
  zoom?: number;
  label?: string;
  ts: number;
}

interface LiveEarthMapProps {
  visitorMarkers: LiveMapMarker[];
  orders: StoreOrder[];
  themeMode: MapThemeMode;
  projectionMode: MapProjectionMode;
  autoSpin: boolean;
  flyTarget: FlyTarget | null;
  onUserInteract?: () => void;
}

function buildMapStyle(
  themeMode: MapThemeMode,
  projectionMode: MapProjectionMode
): StyleSpecification {
  if (themeMode === "earth") {
    return {
      version: 8,
      projection: { type: projectionMode },
      sky: {
        "sky-color": "#050b16",
        "sky-horizon-blend": 0.45,
        "horizon-color": "#1d4ed8",
        "horizon-fog-blend": 0.35,
        "fog-color": "#09111f",
        "fog-ground-blend": 0.1,
        "atmosphere-blend": 0.85,
      },
      sources: {
        "esri-world-imagery": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          attribution: "Esri, Maxar, Earthstar Geographics",
          maxzoom: 18,
        },
        "esri-labels": {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          attribution: "Esri",
          maxzoom: 18,
        },
      },
      layers: [
        {
          id: "satellite-layer",
          type: "raster",
          source: "esri-world-imagery",
          paint: {
            "raster-brightness-min": 0.04,
            "raster-contrast": 0.08,
            "raster-saturation": 0.08,
          },
        },
        {
          id: "labels-layer",
          type: "raster",
          source: "esri-labels",
          paint: {
            "raster-opacity": 0.94,
          },
        },
      ],
    };
  }

  return {
    version: 8,
    projection: { type: projectionMode },
    sky: {
      "sky-color": "#eef2f6",
      "sky-horizon-blend": 0.25,
      "horizon-color": "#f8fafc",
      "horizon-fog-blend": 0.2,
      "fog-color": "#f8fafc",
      "fog-ground-blend": 0.05,
      "atmosphere-blend": 0.3,
    },
    sources: {
      "esri-street-light": {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Esri, HERE, Garmin, OpenStreetMap",
        maxzoom: 18,
      },
    },
    layers: [
      {
        id: "clean-light-layer",
        type: "raster",
        source: "esri-street-light",
      },
    ],
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatRelativeTime(isoString: string): string {
  const diffSec = Math.max(
    0,
    Math.round((Date.now() - new Date(isoString).getTime()) / 1000)
  );
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  return `${diffHr}h ago`;
}

export const LiveEarthMap: React.FC<LiveEarthMapProps> = ({
  visitorMarkers,
  orders,
  themeMode,
  projectionMode,
  autoSpin,
  flyTarget,
  onUserInteract,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapMarker[]>([]);
  const styleKeyRef = useRef<string>(`${themeMode}:${projectionMode}`);
  const [mapReady, setMapReady] = useState(false);

  // Initialize MapLibre WebGL Globe
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: buildMapStyle(themeMode, projectionMode),
      center: [78.9629, 21.5937], // Focus India & surrounding Asia at startup
      zoom: 2.35,
      minZoom: 0.9,
      maxZoom: 17,
      pitch: 12,
      attributionControl: false,
    });

    map.addControl(
      new AttributionControl({ compact: true }),
      "bottom-left"
    );

    map.on("load", () => {
      setMapReady(true);
    });

    const handleInteract = () => {
      onUserInteract?.();
    };
    map.on("dragstart", handleInteract);
    map.on("wheel", handleInteract);
    map.on("touchstart", handleInteract);

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update theme or projection seamlessly (skip initial mount style reload)
  useEffect(() => {
    const map = mapRef.current;
    const nextKey = `${themeMode}:${projectionMode}`;
    if (!map || styleKeyRef.current === nextKey) return;
    styleKeyRef.current = nextKey;
    map.setStyle(buildMapStyle(themeMode, projectionMode));
    map.once("styledata", () => {
      try {
        map.setProjection({ type: projectionMode });
      } catch {}
    });
  }, [themeMode, projectionMode]);

  // Smooth gentle Earth auto-rotation when enabled & zoomed out
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !autoSpin) return;

    const spinTimer = setInterval(() => {
      if (!map || map.isMoving() || map.getZoom() > 4.2) return;
      const center = map.getCenter();
      center.lng = (center.lng + 0.35 + 180) % 360 - 180;
      map.easeTo({
        center,
        duration: 120,
        easing: (n: number) => n,
      });
    }, 120);

    return () => clearInterval(spinTimer);
  }, [autoSpin]);

  // Fly to searched / selected target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    map.flyTo({
      center: [flyTarget.lng, flyTarget.lat],
      zoom: flyTarget.zoom ?? 6.2,
      pitch: themeMode === "earth" ? 28 : 12,
      speed: 1.15,
      curve: 1.4,
      essential: true,
    });
  }, [flyTarget, themeMode]);

  // Render interactive Visitor + Order pins on the map/globe
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // 1. Customer Orders (Purple pulsing dots matching Shopify Live View legend)
    const activeOrders = orders.filter((o) => !o.cancelled).slice(0, 35);
    activeOrders.forEach((order) => {
      const geo = resolveGeoCoords({
        city: order.delivery?.city,
        region: order.delivery?.state,
        country: order.delivery?.country || "IN",
      });
      if (!geo) return;

      const pt = spreadCoLocatedCoord(geo.lat, geo.lng, `ord-${order.id}`, 0.05);
      const el = document.createElement("button");
      el.type = "button";
      el.className = "lim-map-pin-order";
      el.setAttribute(
        "aria-label",
        `Order #${order.orderNumber} in ${order.delivery?.city || "India"}`
      );
      el.innerHTML = `
        <span class="lim-pin-inner">
          <span class="lim-pin-halo lim-pin-halo-order"></span>
          <span class="lim-pin-core lim-pin-core-order"></span>
        </span>
      `;

      const cityText = [order.delivery?.city, order.delivery?.state]
        .filter(Boolean)
        .join(", ");
      const custName = [order.customer?.firstName, order.customer?.lastName]
        .filter(Boolean)
        .join(" ");

      const popup = new MapPopup({
        offset: 14,
        closeButton: false,
        maxWidth: "240px",
      }).setHTML(`
        <div style="font-family: system-ui, sans-serif; padding: 2px 4px; color: #111827;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="width:8px;height:8px;border-radius:999px;background:#7928ca;display:inline-block;"></span>
            <strong style="font-size:12px;">Order #${escapeHtml(String(order.orderNumber))}</strong>
            <span style="margin-left:auto;font-weight:700;font-size:12px;color:#059669;">₹${escapeHtml(formatINR(order.total || 0))}</span>
          </div>
          <div style="font-size:11px;font-weight:600;">${escapeHtml(custName || "Customer")}</div>
          <div style="font-size:11px;color:#4b5563;">${escapeHtml(cityText || "India")}</div>
          <div style="font-size:10px;color:#6b7280;margin-top:3px;">${escapeHtml(order.fulfillment?.status || "Unfulfilled")} • ${escapeHtml(order.payment?.status || "Pending")}</div>
        </div>
      `);

      const marker = new MapMarker({ element: el, anchor: "center" })
        .setLngLat([pt.lng, pt.lat])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
    });

    // 2. Live & Recent Visitors (Bright glowing Cyan/Emerald beacons)
    visitorMarkers.forEach((v) => {
      const spreadRadius = v.geoSource === "gps" ? 0.00015 : 0.03;
      const pt = spreadCoLocatedCoord(v.lat, v.lng, v.sessionId, spreadRadius);
      const el = document.createElement("button");
      el.type = "button";
      el.className = v.isLiveNow
        ? "lim-map-pin-visitor lim-map-pin-live"
        : "lim-map-pin-visitor";
      el.setAttribute("aria-label", `Visitor in ${v.location}`);

      const isCheckout = v.inCheckout;
      const isCart = v.inCart;
      const statusLabel = isCheckout
        ? "Checking out now"
        : isCart
          ? "Item in cart"
          : v.isLiveNow
            ? "Active right now"
            : "Visited recently";

      const shortCity = escapeHtml(
        (v.city || v.location.split(",")[0] || "Live Visitor").trim()
      );
      const precisionLabel =
        v.geoSource === "gps"
          ? "GPS Exact"
          : v.geoSource === "checkout"
            ? "Checkout City"
            : "ISP Approx";
      const precisionColor =
        v.geoSource === "gps"
          ? "#047857"
          : v.geoSource === "checkout"
            ? "#0369a1"
            : "#6b7280";

      el.innerHTML = v.isLiveNow
        ? `
          <span class="lim-pin-inner">
            <span class="lim-pin-halo lim-pin-halo-live"></span>
            <span class="lim-pin-core lim-pin-core-live"></span>
            <span class="lim-pin-live-tag">${shortCity} • Live</span>
          </span>
        `
        : `
          <span class="lim-pin-inner">
            <span class="lim-pin-core lim-pin-core-recent"></span>
          </span>
        `;

      const badgeColor = isCheckout
        ? "#d97706"
        : isCart
          ? "#0284c7"
          : v.isLiveNow
            ? "#059669"
            : "#64748b";

      const popup = new MapPopup({
        offset: 14,
        closeButton: false,
        maxWidth: "260px",
      }).setHTML(`
        <div style="font-family: system-ui, sans-serif; padding: 2px 4px; color: #111827;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="width:8px;height:8px;border-radius:999px;background:${badgeColor};display:inline-block;"></span>
            <strong style="font-size:11px;color:${badgeColor};">${escapeHtml(statusLabel)}</strong>
            <span style="margin-left:auto;font-size:10px;color:#6b7280;">${escapeHtml(formatRelativeTime(v.lastSeen))}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">
            <span style="font-size:12px;font-weight:700;">${escapeHtml(v.location)}</span>
            <span style="font-size:9px;font-weight:700;padding:1px 5px;border-radius:999px;background:#f3f4f6;color:${precisionColor};">${precisionLabel}</span>
          </div>
          <div style="font-size:11px;color:#374151;">Viewing: <code style="background:#f3f4f6;padding:1px 4px;border-radius:4px;">${escapeHtml(v.path)}</code></div>
          <div style="font-size:10px;color:#6b7280;margin-top:3px;">Source: ${escapeHtml(v.channel)} • ${v.isMobile ? "Mobile" : "Desktop"} • ${v.pageViews} views</div>
        </div>
      `);

      const marker = new MapMarker({ element: el, anchor: "center" })
        .setLngLat([pt.lng, pt.lat])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
    });
  }, [visitorMarkers, orders, mapReady]);

  const handleZoom = (delta: number) => {
    const map = mapRef.current;
    if (!map) return;
    if (delta > 0) map.zoomIn({ duration: 300 });
    else map.zoomOut({ duration: 300 });
  };

  const handleResetView = (preset: "india" | "world") => {
    const map = mapRef.current;
    if (!map) return;
    if (preset === "india") {
      map.flyTo({
        center: [78.9629, 21.5937],
        zoom: 4.1,
        pitch: themeMode === "earth" ? 22 : 8,
        speed: 1.2,
      });
    } else {
      map.flyTo({
        center: [62, 22],
        zoom: 1.85,
        pitch: 10,
        speed: 1.2,
      });
    }
  };

  return (
    <div
      className={`relative w-full h-full ${
        themeMode === "earth"
          ? "bg-[radial-gradient(circle_at_center,#0e1b33_0%,#050912_72%,#020409_100%)]"
          : "bg-[#f4f5f7]"
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Bottom-right Map Zoom & Region Presets */}
      <div className="absolute bottom-20 right-4 z-20 flex flex-col gap-1.5">
        <div className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl shadow-md overflow-hidden flex flex-col">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            className="w-9 h-9 flex items-center justify-center text-base font-bold text-neutral-800 hover:bg-neutral-100 border-b border-neutral-200 cursor-pointer"
            title="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            className="w-9 h-9 flex items-center justify-center text-base font-bold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
            title="Zoom out"
          >
            −
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleResetView("india")}
          className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-neutral-800 hover:bg-neutral-100 shadow-md cursor-pointer"
          title="Center on India"
        >
          India
        </button>
        <button
          type="button"
          onClick={() => handleResetView("world")}
          className="bg-white/95 backdrop-blur-md border border-neutral-200 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-neutral-800 hover:bg-neutral-100 shadow-md cursor-pointer"
          title="Show full globe"
        >
          World
        </button>
      </div>

      {/* Pin Animations CSS (CRITICAL: keep .maplibregl-marker position:absolute so pins align to exact lat/lng) */}
      <style jsx global>{`
        .lim-map-pin-visitor,
        .lim-map-pin-order {
          position: absolute !important;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: transparent;
          border: none;
          padding: 0;
          cursor: pointer;
          z-index: 10;
        }
        .lim-map-pin-order {
          z-index: 15;
        }
        .lim-map-pin-live {
          z-index: 30;
        }
        .lim-pin-inner {
          position: relative;
          width: 24px;
          height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .lim-pin-live-tag {
          position: absolute;
          left: 22px;
          top: 50%;
          transform: translateY(-50%);
          background: rgba(6, 78, 59, 0.92);
          color: #ecfdf5;
          border: 1px solid rgba(16, 185, 129, 0.75);
          font-size: 10px;
          font-weight: 700;
          line-height: 1;
          white-space: nowrap;
          padding: 3px 6px;
          border-radius: 9999px;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
          pointer-events: none;
        }
        .lim-pin-halo {
          position: absolute;
          border-radius: 9999px;
          animation: limBeaconPing 2.2s cubic-bezier(0, 0, 0.2, 1) infinite;
        }
        .lim-pin-halo-live {
          width: 26px;
          height: 26px;
          background: rgba(6, 214, 160, 0.55);
          box-shadow: 0 0 16px rgba(16, 185, 129, 0.85);
        }
        .lim-pin-halo-order {
          width: 18px;
          height: 18px;
          background: rgba(121, 40, 202, 0.35);
          animation-duration: 2.8s;
        }
        .lim-pin-core {
          position: relative;
          border-radius: 9999px;
          border: 2px solid #ffffff;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.45);
        }
        .lim-pin-core-live {
          width: 12px;
          height: 12px;
          background: #06d6a0;
        }
        .lim-pin-core-recent {
          width: 8px;
          height: 8px;
          background: #38bdf8;
          opacity: 0.85;
        }
        .lim-pin-core-order {
          width: 9px;
          height: 9px;
          background: #7928ca;
        }
        @keyframes limBeaconPing {
          0% {
            transform: scale(0.55);
            opacity: 0.9;
          }
          75%,
          100% {
            transform: scale(2.1);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
};

export default LiveEarthMap;
