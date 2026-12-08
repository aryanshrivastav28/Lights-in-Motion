"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { isAdminPathname } from "@/lib/config/admin-route";
import { useCart } from "@/context/CartContext";
import type { TrafficType } from "@/lib/data/live-sessions-store";

const SESSION_KEY = "lim_visit_sid_v1";
const ATTR_KEY = "lim_visit_attr_v1";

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

export function SessionTracker() {
  const pathname = usePathname() || "/";
  const { cartCount } = useCart();
  const lastTrackedPathRef = useRef<string | null>(null);
  const inCartRef = useRef<boolean>(false);
  const prevInCartRef = useRef<boolean>(cartCount > 0);
  inCartRef.current = cartCount > 0;

  useEffect(() => {
    if (isAdminPathname(pathname)) return;

    const sendPing = (isNewView: boolean) => {
      try {
        const sessionId = getOrCreateSessionId();
        const { channel, trafficType } = detectAttribution();
        const payload = JSON.stringify({
          sessionId,
          channel,
          trafficType,
          path: pathname,
          inCart: inCartRef.current,
          inCheckout: pathname.startsWith("/checkout"),
          isNewView,
        });

        fetch("/api/analytics/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      } catch {}
    };

    const isNewView = lastTrackedPathRef.current !== pathname;
    lastTrackedPathRef.current = pathname;
    const initialTimer = setTimeout(() => {
      sendPing(isNewView);
    }, 800);

    // Heartbeat every 40s while tab is active so Live View stays real-time inside the 3-minute window
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        sendPing(false);
      }
    }, 40_000);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendPing(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [pathname]);

  // Immediately report active-cart status transitions to Live View
  useEffect(() => {
    if (isAdminPathname(pathname)) return;
    const hasCart = cartCount > 0;
    if (hasCart === prevInCartRef.current) return;
    prevInCartRef.current = hasCart;
    try {
      const sessionId = getOrCreateSessionId();
      const { channel, trafficType } = detectAttribution();
      fetch("/api/analytics/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          channel,
          trafficType,
          path: pathname,
          inCart: hasCart,
          inCheckout: pathname.startsWith("/checkout"),
          isNewView: false,
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }, [cartCount, pathname]);

  return null;
}

export default SessionTracker;
