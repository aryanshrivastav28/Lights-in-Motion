import { NextRequest, NextResponse } from "next/server";
import { isAdminPathname } from "@/lib/config/admin-route";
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

export async function GET() {
  try {
    const stats = await getLiveSessionStatsAsync();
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

    const city = decodeHeaderValue(req.headers.get("x-vercel-ip-city"));
    const region = decodeHeaderValue(req.headers.get("x-vercel-ip-country-region"));
    const country = decodeHeaderValue(req.headers.get("x-vercel-ip-country"));
    const rawLat = req.headers.get("x-vercel-ip-latitude");
    const rawLng = req.headers.get("x-vercel-ip-longitude");
    const parsedLat = rawLat ? Number(rawLat) : NaN;
    const parsedLng = rawLng ? Number(rawLng) : NaN;
    const lat = Number.isFinite(parsedLat) ? parsedLat : undefined;
    const lng = Number.isFinite(parsedLng) ? parsedLng : undefined;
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
