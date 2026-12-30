import { NextRequest, NextResponse } from "next/server";
import { isAdminPathname } from "@/lib/config/admin-route";
import { requireAdmin } from "@/lib/security/admin-auth";
import {
  getLiveSessionStatsAsync,
  recordSessionPingAsync,
  type TrafficType,
} from "@/lib/data/live-sessions-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BOT_UA_REGEX =
  /bot|crawler|spider|slurp|duckduckbot|yandexbot|baiduspider|facebookexternalhit|whatsapp|petalbot|semrush|ahrefs|mj12bot|headlesschrome|lighthouse/i;

function decodeHeaderValue(val: string | null): string | undefined {
  if (!val) return undefined;
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

export async function GET(req: NextRequest) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const startParam = req.nextUrl.searchParams.get("start") || undefined;
    const endParam = req.nextUrl.searchParams.get("end") || undefined;
    const stats = await getLiveSessionStatsAsync({
      startDate: startParam,
      endDate: endParam,
    });
    return NextResponse.json({ success: true, stats });
  } catch (error) {
    console.error("Failed to load live session stats:", error);
    return NextResponse.json(
      { success: false, error: "Failed to load live session stats" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get("user-agent") || "";
    if (BOT_UA_REGEX.test(ua)) {
      return NextResponse.json({ success: true, ignored: "bot" });
    }

    const body = await req.json().catch(() => null);
    if (!body || !body.sessionId) {
      return NextResponse.json(
        { success: false, error: "sessionId required" },
        { status: 400 }
      );
    }

    const path = String(body.path || "/");
    if (isAdminPathname(path)) {
      return NextResponse.json({ success: true, ignored: "admin" });
    }

    const rawExactLat = Number(body.exactLat);
    const rawExactLng = Number(body.exactLng);
    const hasValidExactCoords =
      Number.isFinite(rawExactLat) &&
      Number.isFinite(rawExactLng) &&
      rawExactLat >= -90 &&
      rawExactLat <= 90 &&
      rawExactLng >= -180 &&
      rawExactLng <= 180;

    const exactCity =
      typeof body.exactCity === "string" && body.exactCity.trim()
        ? body.exactCity.trim().slice(0, 80)
        : undefined;
    const exactRegion =
      typeof body.exactRegion === "string" && body.exactRegion.trim()
        ? body.exactRegion.trim().slice(0, 80)
        : undefined;
    const exactCountry =
      typeof body.exactCountry === "string" && body.exactCountry.trim()
        ? body.exactCountry.trim().slice(0, 80)
        : undefined;

    const requestedGeoSource =
      body.geoSource === "gps" && hasValidExactCoords
        ? ("gps" as const)
        : body.geoSource === "checkout" && (exactCity || hasValidExactCoords)
          ? ("checkout" as const)
          : ("ip" as const);

    const ipCity = decodeHeaderValue(req.headers.get("x-vercel-ip-city"));
    const ipRegion = decodeHeaderValue(req.headers.get("x-vercel-ip-country-region"));
    const ipCountry = decodeHeaderValue(req.headers.get("x-vercel-ip-country"));
    const rawLat = req.headers.get("x-vercel-ip-latitude");
    const rawLng = req.headers.get("x-vercel-ip-longitude");
    const parsedLat = rawLat ? Number(rawLat) : NaN;
    const parsedLng = rawLng ? Number(rawLng) : NaN;
    const ipLat = Number.isFinite(parsedLat) ? parsedLat : undefined;
    const ipLng = Number.isFinite(parsedLng) ? parsedLng : undefined;

    const city = exactCity || ipCity;
    const region = exactRegion || ipRegion;
    const country = exactCountry || ipCountry;
    const lat = hasValidExactCoords ? rawExactLat : requestedGeoSource === "checkout" ? undefined : ipLat;
    const lng = hasValidExactCoords ? rawExactLng : requestedGeoSource === "checkout" ? undefined : ipLng;
    const isMobile = /mobile|android|iphone|ipad/i.test(ua);

    const trafficType: TrafficType =
      body.trafficType === "organic" ||
      body.trafficType === "direct" ||
      body.trafficType === "paid" ||
      body.trafficType === "unknown"
        ? body.trafficType
        : "direct";

    const result = await recordSessionPingAsync({
      sessionId: String(body.sessionId),
      channel: String(body.channel || "direct"),
      trafficType,
      path,
      city,
      region,
      country,
      lat,
      lng,
      geoSource: requestedGeoSource,
      inCart: Boolean(body.inCart),
      inCheckout: Boolean(body.inCheckout),
      isMobile,
      isNewView: Boolean(body.isNewView),
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Session ping error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to record session" },
      { status: 500 }
    );
  }
}
