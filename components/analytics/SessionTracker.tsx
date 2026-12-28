"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { isAdminPathname } from "@/lib/config/admin-route";
import type { TrafficType } from "@/lib/data/live-sessions-store";

const SESSION_KEY = "lim_visit_sid_v1";
const ATTR_KEY = "lim_visit_attr_v1";
const EXACT_GEO_SESSION_KEY = "lim_exact_geo_v1";
const DEVICE_GPS_STORAGE_KEY = "lim_device_gps_v1";
const GPS_PROMPTED_SESSION_KEY = "lim_gps_prompted_v1";
const GPS_DENIED_COOLDOWN_KEY = "lim_gps_denied_ts_v1";
const GPS_DENIED_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const GPS_REFRESH_INTERVAL_MS = 90_000;

interface ExactGeoPayload {
  exactLat?: number;
  exactLng?: number;
  exactCity?: string;
  exactRegion?: string;
  exactCountry?: string;
  geoSource: "gps" | "checkout";
  ts?: number;
}

interface GpsCaptureResult {
  payload: ExactGeoPayload | null;
  errorCode?: number;
}

function readCachedExactGeo(): ExactGeoPayload | null {
  try {
    const rawSession = sessionStorage.getItem(EXACT_GEO_SESSION_KEY);
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as ExactGeoPayload;
      if (parsed && (parsed.geoSource === "gps" || parsed.geoSource === "checkout")) {
        return parsed;
      }
    }
    const rawDevice = localStorage.getItem(DEVICE_GPS_STORAGE_KEY);
    if (rawDevice) {
      const parsed = JSON.parse(rawDevice) as ExactGeoPayload;
      if (parsed && parsed.geoSource === "gps" && parsed.ts && Date.now() - parsed.ts < 15 * 60 * 1000) {
        return parsed;
      }
    }
  } catch {}
  return null;
}

function requestGeolocationPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

async function captureBrowserGpsInternal(): Promise<GpsCaptureResult> {
  if (typeof window === "undefined" || !("geolocation" in navigator) || !window.isSecureContext) {
    return { payload: null };
  }

  let pos: GeolocationPosition;
  try {
    pos = await requestGeolocationPosition({
      enableHighAccuracy: true,
      timeout: 12_000,
      maximumAge: 60_000,
    });
  } catch (err) {
    const code = typeof (err as GeolocationPositionError)?.code === "number"
      ? (err as GeolocationPositionError).code
      : undefined;
    // Permission denied by user: do not retry immediately
    if (code === 1) {
      try {
        localStorage.setItem(GPS_DENIED_COOLDOWN_KEY, String(Date.now()));
      } catch {}
      return { payload: null, errorCode: 1 };
    }
    // Hardware GPS timed out or unavailable indoors: fall back to Wi-Fi / network accuracy
    try {
      pos = await requestGeolocationPosition({
        enableHighAccuracy: false,
        timeout: 8_000,
        maximumAge: 180_000,
      });
    } catch (fallbackErr) {
      const fallbackCode = typeof (fallbackErr as GeolocationPositionError)?.code === "number"
        ? (fallbackErr as GeolocationPositionError).code
        : code;
      if (fallbackCode === 1) {
        try {
          localStorage.setItem(GPS_DENIED_COOLDOWN_KEY, String(Date.now()));
        } catch {}
      }
      return { payload: null, errorCode: fallbackCode };
    }
  }

  const exactLat = Number(pos.coords.latitude.toFixed(6));
  const exactLng = Number(pos.coords.longitude.toFixed(6));
  let exactCity = "";
  let exactRegion = "";
  let exactCountry = "IN";

  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${exactLat}&longitude=${exactLng}&localityLanguage=en`
    );
    if (res.ok) {
      const data = await res.json();
      const locality = String(data?.locality || "").trim();
      const city = String(data?.city || "").trim();
      exactCity =
        locality && city && locality.toLowerCase() !== city.toLowerCase()
          ? `${locality}, ${city}`
          : city || locality;
      exactRegion = String(data?.principalSubdivision || "").trim();
      exactCountry = String(data?.countryCode || "IN").trim();
    }
  } catch {}

  const payload: ExactGeoPayload = {
    exactLat,
    exactLng,
    exactCity: exactCity || "Exact GPS",
    exactRegion,
    exactCountry,
    geoSource: "gps",
    ts: Date.now(),
  };
  try {
    sessionStorage.setItem(EXACT_GEO_SESSION_KEY, JSON.stringify(payload));
    localStorage.setItem(DEVICE_GPS_STORAGE_KEY, JSON.stringify(payload));
    localStorage.removeItem(GPS_DENIED_COOLDOWN_KEY);
    window.dispatchEvent(new Event("lim:exact-geo"));
  } catch {}
  return { payload };
}

export async function captureAndStoreBrowserGps(): Promise<ExactGeoPayload | null> {
  const { payload } = await captureBrowserGpsInternal();
  return payload;
}

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `sid_${crypto.randomUUID()}`
        : `sid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_KEY, generated);
    return generated;
  } catch {
    return `sid_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

function detectAttribution(): { channel: string; trafficType: TrafficType } {
  try {
    const cached = sessionStorage.getItem(ATTR_KEY);
    if (cached) {
      return JSON.parse(cached) as { channel: string; trafficType: TrafficType };
    }
  } catch {}

  let channel = "direct";
  let trafficType: TrafficType = "direct";

  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = (params.get("utm_source") || "").toLowerCase();
    const utmMedium = (params.get("utm_medium") || "").toLowerCase();
    const hasFbclid = params.has("fbclid");
    const hasGclid = params.has("gclid");
    const ref = (document.referrer || "").toLowerCase();

    let refHost = "";
    if (ref) {
      try {
        refHost = new URL(ref).hostname.toLowerCase();
      } catch {}
    }
    const selfHost = window.location.hostname.toLowerCase();
    if (refHost && (refHost === selfHost || refHost.endsWith(`.${selfHost}`))) {
      refHost = "";
    }

    const isPaid =
      hasFbclid ||
      hasGclid ||
      /cpc|ppc|paid|ads|sponsored/.test(utmMedium);

    if (hasFbclid && (!utmSource || utmSource.includes("fb") || utmSource.includes("meta") || utmSource.includes("ig"))) {
      channel = utmSource.includes("ig") || utmSource.includes("instagram") ? "instagram" : "meta_ads";
      trafficType = "paid";
    } else if (utmSource) {
      if (utmSource.includes("ig") || utmSource.includes("instagram")) channel = "instagram";
      else if (utmSource.includes("fb") || utmSource.includes("facebook")) channel = "facebook";
      else if (utmSource.includes("google")) channel = "google";
      else if (utmSource.includes("wishlink")) channel = "wishlink";
      else if (utmSource.includes("chatgpt")) channel = "chatgpt";
      else channel = utmSource.replace(/[^a-z0-9._-]/g, "").slice(0, 32) || "unknown";

      trafficType = isPaid ? "paid" : "organic";
    } else if (refHost) {
      if (refHost.includes("instagram")) {
        channel = "instagram";
        trafficType = isPaid ? "paid" : "organic";
      } else if (refHost.includes("facebook") || refHost.includes("fb.")) {
        channel = "facebook";
        trafficType = isPaid ? "paid" : "organic";
      } else if (refHost.includes("google.")) {
        channel = "google";
        trafficType = hasGclid ? "paid" : "organic";
      } else if (refHost.includes("bing.")) {
        channel = "bing";
        trafficType = "organic";
      } else if (refHost.includes("duckduckgo.")) {
        channel = "duckduckgo";
        trafficType = "organic";
      } else if (refHost.includes("chatgpt.") || refHost.includes("openai.")) {
        channel = "chatgpt.com";
        trafficType = "unknown";
      } else if (refHost.includes("wishlink")) {
        channel = "wishlink";
        trafficType = "organic";
      } else {
        channel = refHost.slice(0, 48);
        trafficType = "unknown";
      }
    } else {
      channel = "direct";
      trafficType = "direct";
    }

    const result = { channel, trafficType };
    try {
      sessionStorage.setItem(ATTR_KEY, JSON.stringify(result));
    } catch {}
    return result;
  } catch {
    return { channel, trafficType };
  }
}

function sendSessionPing(pathname: string, inCart: boolean, isNewView: boolean) {
  try {
    const sessionId = getOrCreateSessionId();
    const { channel, trafficType } = detectAttribution();
    const exactGeo = readCachedExactGeo();
    const payload = JSON.stringify({
      sessionId,
      channel,
      trafficType,
      path: pathname,
      inCart,
      inCheckout: pathname.startsWith("/checkout"),
      isNewView,
      ...(exactGeo
        ? {
            exactLat: exactGeo.exactLat,
            exactLng: exactGeo.exactLng,
            exactCity: exactGeo.exactCity,
            exactRegion: exactGeo.exactRegion,
            exactCountry: exactGeo.exactCountry,
            geoSource: exactGeo.geoSource,
          }
        : {}),
    });

    fetch("/api/analytics/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

function isAdminTrackingBlocked(pathname: string): boolean {
  if (isAdminPathname(pathname)) return true;
  return typeof document !== "undefined" && Boolean(document.querySelector('[data-lim-admin-shell="true"]'));
}

async function getGeoPermissionState(): Promise<PermissionState | "unsupported"> {
  try {
    if (!("permissions" in navigator) || typeof navigator.permissions.query !== "function") {
      return "unsupported";
    }
    const perm = await navigator.permissions.query({ name: "geolocation" });
    return perm.state;
  } catch {
    return "unsupported";
  }
}

export function SessionTracker() {
  const pathname = usePathname() || "/";
  const { cartCount } = useCart();
  const lastTrackedPathRef = useRef<string | null>(null);
  const inCartRef = useRef<boolean>(false);
  const prevInCartRef = useRef<boolean>(cartCount > 0);
  inCartRef.current = cartCount > 0;

  useEffect(() => {
    if (isAdminTrackingBlocked(pathname)) return;

    let cancelled = false;
    let removeGestureListeners: (() => void) | null = null;

    const sendPing = (isNewView: boolean) => {
      sendSessionPing(pathname, inCartRef.current, isNewView);
    };

    const ensureVisitorGps = async (allowPrompt: boolean) => {
      if (cancelled || typeof window === "undefined" || !("geolocation" in navigator) || !window.isSecureContext) {
        return;
      }

      const cached = readCachedExactGeo();
      if (cached?.geoSource === "gps" && cached.ts && Date.now() - cached.ts < GPS_REFRESH_INTERVAL_MS) {
        return;
      }

      const permState = await getGeoPermissionState();
      if (cancelled || permState === "denied") return;

      if (permState === "granted") {
        await captureBrowserGpsInternal();
        return;
      }

      if (!allowPrompt) return;

      try {
        const deniedTsRaw = localStorage.getItem(GPS_DENIED_COOLDOWN_KEY);
        const deniedTs = deniedTsRaw ? Number(deniedTsRaw) : 0;
        if (deniedTs && Date.now() - deniedTs < GPS_DENIED_COOLDOWN_MS) {
          return;
        }
        if (sessionStorage.getItem(GPS_PROMPTED_SESSION_KEY) === "1") {
          return;
        }
        sessionStorage.setItem(GPS_PROMPTED_SESSION_KEY, "1");
      } catch {}

      const result = await captureBrowserGpsInternal();
      if (cancelled || result.payload || result.errorCode === 1) return;

      // Fallback for mobile browsers (e.g. iOS Safari / in-app WebViews) that require a user gesture to show the native GPS prompt
      const postAttemptState = await getGeoPermissionState();
      if (cancelled || postAttemptState === "denied" || postAttemptState === "granted") return;

      const onFirstGesture = () => {
        if (removeGestureListeners) {
          removeGestureListeners();
          removeGestureListeners = null;
        }
        if (!cancelled) {
          captureBrowserGpsInternal().catch(() => {});
        }
      };

      window.addEventListener("pointerdown", onFirstGesture, { capture: true, once: true, passive: true });
      window.addEventListener("keydown", onFirstGesture, { capture: true, once: true, passive: true });
      removeGestureListeners = () => {
        window.removeEventListener("pointerdown", onFirstGesture, { capture: true });
        window.removeEventListener("keydown", onFirstGesture, { capture: true });
      };
    };

    const isNewView = lastTrackedPathRef.current !== pathname;
    lastTrackedPathRef.current = pathname;
    const initialTimer = setTimeout(() => {
      sendPing(isNewView);
      ensureVisitorGps(true);
    }, 800);

    // Heartbeat every 40s while tab is active so Live View stays real-time inside the 3-minute window
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        sendPing(false);
        ensureVisitorGps(false);
      }
    }, 40_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendPing(false);
        ensureVisitorGps(false);
      }
    };
    const onExactGeoUpdate = () => {
      sendPing(false);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("lim:exact-geo", onExactGeoUpdate);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
      if (removeGestureListeners) removeGestureListeners();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("lim:exact-geo", onExactGeoUpdate);
    };
  }, [pathname]);

  // Immediately report active-cart status transitions to Live View
  useEffect(() => {
    if (isAdminTrackingBlocked(pathname)) return;
    const hasCart = cartCount > 0;
    if (hasCart === prevInCartRef.current) return;
    prevInCartRef.current = hasCart;
    sendSessionPing(pathname, hasCart, false);
  }, [cartCount, pathname]);

  return null;
}

export default SessionTracker;
