import { Pool } from "pg";
import { resolveWorkingPool } from "./cloud-store";
import { resolveGeoCoords } from "./geo-coords";

export type TrafficType = "organic" | "direct" | "paid" | "unknown";
export type GeoSourceType = "gps" | "checkout" | "ip";

export interface LiveSessionPing {
  sessionId: string;
  channel: string;
  trafficType: TrafficType;
  path: string;
  city?: string;
  region?: string;
  country?: string;
  lat?: number;
  lng?: number;
  geoSource?: GeoSourceType;
  inCart?: boolean;
  inCheckout?: boolean;
  isMobile?: boolean;
  isNewView?: boolean;
}

export interface LiveMapMarker {
  sessionId: string;
  path: string;
  channel: string;
  trafficType: TrafficType;
  location: string;
  city: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
  geoSource?: GeoSourceType;
  isLiveNow: boolean;
  inCart: boolean;
  inCheckout: boolean;
  pageViews: number;
  isMobile: boolean;
  lastSeen: string;
}

export interface LiveSessionStats {
  totalTrackedSessions: number;
  activeVisitorsNow: number;
  todaySessions: number;
  totalPageViews: number;
  activeCarts: number;
  checkingOutNow: number;
  byTrafficType: {
    organic: number;
    direct: number;
    paid: number;
    unknown: number;
  };
  byChannel: Array<{
    channel: string;
    trafficType: TrafficType;
    sessions: number;
  }>;
  topLocations: Array<{
    name: string;
    count: number;
    lat?: number;
    lng?: number;
  }>;
  recentVisits: Array<{
    sessionId: string;
    path: string;
    channel: string;
    location: string;
    lat?: number;
    lng?: number;
    geoSource?: GeoSourceType;
    lastSeen: string;
    pageViews: number;
    isMobile: boolean;
    inCart?: boolean;
    inCheckout?: boolean;
    isLiveNow?: boolean;
  }>;
  liveMarkers: LiveMapMarker[];
  monthlyBreakdown?: Array<{
    monthKey: string;
    label: string;
    sessions: number;
    pageViews: number;
  }>;
  dailyBreakdown?: Array<{
    date: string;
    sessions: number;
    pageViews: number;
  }>;
  appliedRange?: {
    startDate?: string;
    endDate?: string;
  };
}

export interface LiveSessionQueryOptions {
  startDate?: string;
  endDate?: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function toIstDateKey(ms: number): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

interface MemorySessionRow {
  sessionId: string;
  firstSeen: number;
  lastSeen: number;
  channel: string;
  trafficType: TrafficType;
  path: string;
  city: string;
  region: string;
  country: string;
  lat: number | null;
  lng: number | null;
  geoSource: GeoSourceType;
  inCart: boolean;
  inCheckout: boolean;
  pageViews: number;
  isMobile: boolean;
}

function geoSourceRank(src?: string | null): number {
  if (src === "gps") return 3;
  if (src === "checkout") return 2;
  return 1;
}

const globalForSessions = globalThis as unknown as {
  __limSessionsTableReady?: boolean;
  __limMemorySessions?: Map<string, MemorySessionRow>;
};

if (!globalForSessions.__limMemorySessions) {
  globalForSessions.__limMemorySessions = new Map();
}

async function ensureSessionsTable(pool: Pool): Promise<void> {
  if (globalForSessions.__limSessionsTableReady) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS lim_live_sessions (
      session_id TEXT PRIMARY KEY,
      first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      channel TEXT NOT NULL DEFAULT 'direct',
      traffic_type TEXT NOT NULL DEFAULT 'direct',
      path TEXT NOT NULL DEFAULT '/',
      city TEXT,
      region TEXT,
      country TEXT,
      lat DOUBLE PRECISION,
      lng DOUBLE PRECISION,
      geo_source TEXT DEFAULT 'ip',
      in_cart BOOLEAN NOT NULL DEFAULT FALSE,
      in_checkout BOOLEAN NOT NULL DEFAULT FALSE,
      page_views INTEGER NOT NULL DEFAULT 1,
      is_mobile BOOLEAN NOT NULL DEFAULT FALSE
    );
  `);
  await pool.query(`
    ALTER TABLE lim_live_sessions
    ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS geo_source TEXT DEFAULT 'ip';
  `);
  await pool.query(`
    CREATE INDEX IF NOT EXISTS lim_live_sessions_last_seen_idx
    ON lim_live_sessions (last_seen DESC);
  `);
  globalForSessions.__limSessionsTableReady = true;
}

export async function recordSessionPingAsync(ping: LiveSessionPing): Promise<{
  recorded: boolean;
  persistedToCloud: boolean;
}> {
  const sid = String(ping.sessionId || "").trim().slice(0, 128);
  if (!sid) return { recorded: false, persistedToCloud: false };

  const channel = String(ping.channel || "direct").toLowerCase().slice(0, 64);
  const trafficType: TrafficType =
    ping.trafficType === "organic" ||
    ping.trafficType === "direct" ||
    ping.trafficType === "paid" ||
    ping.trafficType === "unknown"
      ? ping.trafficType
      : "direct";
  const path = String(ping.path || "/").slice(0, 256);
  const city = (ping.city || "").trim().slice(0, 80);
  const region = (ping.region || "").trim().slice(0, 80);
  const country = (ping.country || "").trim().slice(0, 80);
  const resolvedGeo = resolveGeoCoords({
    lat: ping.lat,
    lng: ping.lng,
    city,
    region,
    country,
  });
  const lat = resolvedGeo ? resolvedGeo.lat : null;
  const lng = resolvedGeo ? resolvedGeo.lng : null;
  const inCart = Boolean(ping.inCart);
  const inCheckout = Boolean(ping.inCheckout);
  const isMobile = Boolean(ping.isMobile);
  const pvIncrement = ping.isNewView ? 1 : 0;
  const incomingSource: GeoSourceType =
    ping.geoSource === "gps" || ping.geoSource === "checkout" ? ping.geoSource : "ip";
  const incomingRank = geoSourceRank(incomingSource);

  // Update local memory cache too (preserve higher-accuracy GPS/Checkout over IP heartbeats)
  const now = Date.now();
  const existing = globalForSessions.__limMemorySessions!.get(sid);
  if (existing) {
    const canUpgradeGeo = incomingRank >= geoSourceRank(existing.geoSource);
    globalForSessions.__limMemorySessions!.set(sid, {
      ...existing,
      lastSeen: now,
      path,
      city: canUpgradeGeo && city ? city : existing.city || city,
      region: canUpgradeGeo && region ? region : existing.region || region,
      country: canUpgradeGeo && country ? country : existing.country || country,
      lat: canUpgradeGeo && lat !== null ? lat : existing.lat ?? lat,
      lng: canUpgradeGeo && lng !== null ? lng : existing.lng ?? lng,
      geoSource: canUpgradeGeo ? incomingSource : existing.geoSource,
      inCart,
      inCheckout,
      isMobile,
      pageViews: existing.pageViews + pvIncrement,
    });
  } else {
    globalForSessions.__limMemorySessions!.set(sid, {
      sessionId: sid,
      firstSeen: now,
      lastSeen: now,
      channel,
      trafficType,
      path,
      city,
      region,
      country,
      lat,
      lng,
      geoSource: incomingSource,
      inCart,
      inCheckout,
      isMobile,
      pageViews: 1,
    });
  }

  const { pool } = await resolveWorkingPool();
  if (!pool) {
    return { recorded: true, persistedToCloud: false };
  }

  try {
    await ensureSessionsTable(pool);
    await pool.query(
      `
      INSERT INTO lim_live_sessions (
        session_id, first_seen, last_seen, channel, traffic_type, path,
        city, region, country, lat, lng, geo_source, in_cart, in_checkout, page_views, is_mobile
      )
      VALUES ($1, NOW(), NOW(), $2, $3, $4, $5, $6, $7, $8, $9, $14, $10, $11, 1, $12)
      ON CONFLICT (session_id)
      DO UPDATE SET
        last_seen = NOW(),
        path = EXCLUDED.path,
        city = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN COALESCE(NULLIF(EXCLUDED.city, ''), lim_live_sessions.city)
          ELSE COALESCE(NULLIF(lim_live_sessions.city, ''), EXCLUDED.city)
        END,
        region = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN COALESCE(NULLIF(EXCLUDED.region, ''), lim_live_sessions.region)
          ELSE COALESCE(NULLIF(lim_live_sessions.region, ''), EXCLUDED.region)
        END,
        country = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN COALESCE(NULLIF(EXCLUDED.country, ''), lim_live_sessions.country)
          ELSE COALESCE(NULLIF(lim_live_sessions.country, ''), EXCLUDED.country)
        END,
        lat = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN COALESCE(EXCLUDED.lat, lim_live_sessions.lat)
          ELSE COALESCE(lim_live_sessions.lat, EXCLUDED.lat)
        END,
        lng = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN COALESCE(EXCLUDED.lng, lim_live_sessions.lng)
          ELSE COALESCE(lim_live_sessions.lng, EXCLUDED.lng)
        END,
        geo_source = CASE
          WHEN (CASE EXCLUDED.geo_source WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END) >=
               (CASE COALESCE(lim_live_sessions.geo_source, 'ip') WHEN 'gps' THEN 3 WHEN 'checkout' THEN 2 ELSE 1 END)
          THEN EXCLUDED.geo_source
          ELSE COALESCE(lim_live_sessions.geo_source, EXCLUDED.geo_source)
        END,
        in_cart = EXCLUDED.in_cart,
        in_checkout = EXCLUDED.in_checkout,
        is_mobile = EXCLUDED.is_mobile,
        page_views = lim_live_sessions.page_views + $13;
      `,
      [
        sid,
        channel,
        trafficType,
        path,
        city || null,
        region || null,
        country || null,
        lat,
        lng,
        inCart,
        inCheckout,
        isMobile,
        pvIncrement,
        incomingSource,
      ]
    );

    return { recorded: true, persistedToCloud: true };
  } catch (err) {
    console.warn("Postgres session write fallback:", (err as Error).message);
    return { recorded: true, persistedToCloud: false };
  }
}

export async function getLiveSessionStatsAsync(
  options?: LiveSessionQueryOptions
): Promise<LiveSessionStats> {
  const startDate =
    options?.startDate && DATE_RE.test(options.startDate) ? options.startDate : undefined;
  const endDate =
    options?.endDate && DATE_RE.test(options.endDate) ? options.endDate : undefined;
  const startBoundIso = startDate ? `${startDate}T00:00:00.000+05:30` : undefined;
  const endBoundIso = endDate ? `${endDate}T23:59:59.999+05:30` : undefined;

  const rangeClauses: string[] = [];
  const rangeParams: string[] = [];
  if (startBoundIso) {
    rangeParams.push(startBoundIso);
    rangeClauses.push(`first_seen >= $${rangeParams.length}::timestamptz`);
  }
  if (endBoundIso) {
    rangeParams.push(endBoundIso);
    rangeClauses.push(`first_seen <= $${rangeParams.length}::timestamptz`);
  }
  const rangeWhere = rangeClauses.length > 0 ? `WHERE ${rangeClauses.join(" AND ")}` : "";

  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureSessionsTable(pool);

      const [
        liveNowRes,
        totalsRes,
        trafficRes,
        channelRes,
        locRes,
        recentRes,
        markersRes,
        monthlyRes,
        dailyRes,
      ] = await Promise.all([
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes')::int AS active_now,
            COUNT(*) FILTER (WHERE first_seen >= NOW() - INTERVAL '24 hours')::int AS today_sessions,
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes' AND in_cart = TRUE)::int AS active_carts,
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes' AND in_checkout = TRUE)::int AS checking_out
          FROM lim_live_sessions;
        `),
        pool.query(
          `
          SELECT
            COUNT(*)::int AS total_sessions,
            COALESCE(SUM(page_views), 0)::int AS total_page_views
          FROM lim_live_sessions
          ${rangeWhere};
          `,
          rangeParams
        ),
        pool.query(
          `
          SELECT traffic_type, COUNT(*)::int AS cnt
          FROM lim_live_sessions
          ${rangeWhere}
          GROUP BY traffic_type;
          `,
          rangeParams
        ),
        pool.query(
          `
          SELECT channel, traffic_type, COUNT(*)::int AS cnt
          FROM lim_live_sessions
          ${rangeWhere}
          GROUP BY channel, traffic_type
          ORDER BY cnt DESC;
          `,
          rangeParams
        ),
        pool.query(
          `
          SELECT
            COALESCE(NULLIF(CONCAT_WS(', ', NULLIF(city, ''), NULLIF(region, ''), NULLIF(country, '')), ''), 'Unknown location') AS loc_name,
            MAX(city) AS city,
            MAX(region) AS region,
            MAX(country) AS country,
            AVG(lat) AS lat,
            AVG(lng) AS lng,
            COUNT(*)::int AS cnt
          FROM lim_live_sessions
          ${rangeWhere}
          GROUP BY loc_name
          ORDER BY cnt DESC
          LIMIT 8;
          `,
          rangeParams
        ),
        pool.query(`
          SELECT
            session_id, path, channel, traffic_type, city, region, country, lat, lng,
            COALESCE(geo_source, 'ip') AS geo_source,
            last_seen, page_views, is_mobile, in_cart, in_checkout,
            (last_seen >= NOW() - INTERVAL '3 minutes') AS is_live_now
          FROM lim_live_sessions
          ORDER BY last_seen DESC
          LIMIT 16;
        `),
        pool.query(`
          SELECT
            session_id, path, channel, traffic_type, city, region, country, lat, lng,
            COALESCE(geo_source, 'ip') AS geo_source,
            last_seen, page_views, is_mobile, in_cart, in_checkout,
            (last_seen >= NOW() - INTERVAL '3 minutes') AS is_live_now
          FROM lim_live_sessions
          WHERE last_seen >= NOW() - INTERVAL '24 hours'
          ORDER BY last_seen DESC
          LIMIT 60;
        `),
        pool.query(
          `
          SELECT
            TO_CHAR(first_seen AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month_key,
            COUNT(*)::int AS sessions,
            COALESCE(SUM(page_views), 0)::int AS page_views
          FROM lim_live_sessions
          ${rangeWhere}
          GROUP BY month_key
          ORDER BY month_key ASC;
          `,
          rangeParams
        ),
        pool.query(
          `
          SELECT
            TO_CHAR(first_seen AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS date_key,
            COUNT(*)::int AS sessions,
            COALESCE(SUM(page_views), 0)::int AS page_views
          FROM lim_live_sessions
          ${rangeWhere}
          GROUP BY date_key
          ORDER BY date_key ASC;
          `,
          rangeParams
        ),
      ]);

      const ln = liveNowRes.rows[0] || {};
      const t = totalsRes.rows[0] || {};
      const byTrafficType = { organic: 0, direct: 0, paid: 0, unknown: 0 };
      for (const r of trafficRes.rows) {
        const key = r.traffic_type as TrafficType;
        if (key in byTrafficType) {
          byTrafficType[key] = Number(r.cnt) || 0;
        }
      }

      const toLiveMarker = (r: Record<string, unknown>): LiveMapMarker | null => {
        const city = String(r.city || "");
        const region = String(r.region || "");
        const country = String(r.country || "");
        const coords = resolveGeoCoords({
          lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
          lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
          city,
          region,
          country,
        });
        if (!coords) return null;
        return {
          sessionId: String(r.session_id),
          path: String(r.path || "/"),
          channel: String(r.channel || "direct"),
          trafficType: (r.traffic_type as TrafficType) || "direct",
          location: [city, region, country].filter(Boolean).join(", ") || "Direct visitor",
          city,
          region,
          country,
          lat: coords.lat,
          lng: coords.lng,
          geoSource:
            r.geo_source === "gps" || r.geo_source === "checkout"
              ? (r.geo_source as GeoSourceType)
              : "ip",
          isLiveNow: Boolean(r.is_live_now),
          inCart: Boolean(r.in_cart),
          inCheckout: Boolean(r.in_checkout),
          pageViews: Number(r.page_views) || 1,
          isMobile: Boolean(r.is_mobile),
          lastSeen: new Date(String(r.last_seen)).toISOString(),
        };
      };

      const liveMarkers = markersRes.rows
        .map((r) => toLiveMarker(r))
        .filter((m): m is LiveMapMarker => m !== null);

      return {
        totalTrackedSessions: Number(t.total_sessions) || 0,
        activeVisitorsNow: Number(ln.active_now) || 0,
        todaySessions: Number(ln.today_sessions) || 0,
        totalPageViews: Number(t.total_page_views) || 0,
        activeCarts: Number(ln.active_carts) || 0,
        checkingOutNow: Number(ln.checking_out) || 0,
        byTrafficType,
        byChannel: channelRes.rows.map((r) => ({
          channel: String(r.channel),
          trafficType: (r.traffic_type as TrafficType) || "direct",
          sessions: Number(r.cnt) || 0,
        })),
        topLocations: locRes.rows.map((r) => {
          const geo = resolveGeoCoords({
            lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
            lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
            city: r.city ? String(r.city) : null,
            region: r.region ? String(r.region) : null,
            country: r.country ? String(r.country) : null,
          });
          return {
            name: String(r.loc_name),
            count: Number(r.cnt) || 0,
            lat: geo?.lat,
            lng: geo?.lng,
          };
        }),
        recentVisits: recentRes.rows.map((r) => {
          const geo = resolveGeoCoords({
            lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
            lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
            city: r.city ? String(r.city) : null,
            region: r.region ? String(r.region) : null,
            country: r.country ? String(r.country) : null,
          });
          return {
            sessionId: String(r.session_id),
            path: String(r.path || "/"),
            channel: String(r.channel || "direct"),
            location:
              [r.city, r.region, r.country].filter(Boolean).join(", ") || "Direct visitor",
            lat: geo?.lat,
            lng: geo?.lng,
            geoSource:
              r.geo_source === "gps" || r.geo_source === "checkout"
                ? (r.geo_source as GeoSourceType)
                : "ip",
            lastSeen: new Date(r.last_seen).toISOString(),
            pageViews: Number(r.page_views) || 1,
            isMobile: Boolean(r.is_mobile),
            inCart: Boolean(r.in_cart),
            inCheckout: Boolean(r.in_checkout),
            isLiveNow: Boolean(r.is_live_now),
          };
        }),
        liveMarkers,
        monthlyBreakdown: monthlyRes.rows.map((r) => {
          const mk = String(r.month_key || "");
          return {
            monthKey: mk,
            label: formatMonthLabel(mk),
            sessions: Number(r.sessions) || 0,
            pageViews: Number(r.page_views) || 0,
          };
        }),
        dailyBreakdown: dailyRes.rows.map((r) => ({
          date: String(r.date_key || ""),
          sessions: Number(r.sessions) || 0,
          pageViews: Number(r.page_views) || 0,
        })),
        appliedRange: startDate || endDate ? { startDate, endDate } : undefined,
      };
    } catch (err) {
      console.error("[LIVE SESSIONS QUERY ERROR]", err);
    }
  }

  // Fallback in-memory aggregation if no DB pool
  const allRows = Array.from(globalForSessions.__limMemorySessions!.values());
  const startMs = startBoundIso ? new Date(startBoundIso).getTime() : null;
  const endMs = endBoundIso ? new Date(endBoundIso).getTime() : null;
  const rows = allRows.filter((r) => {
    if (startMs !== null && r.firstSeen < startMs) return false;
    if (endMs !== null && r.firstSeen > endMs) return false;
    return true;
  });
  const threeMinAgo = Date.now() - 3 * 60 * 1000;
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const byTrafficType = { organic: 0, direct: 0, paid: 0, unknown: 0 };
  const channelMap = new Map<string, { channel: string; trafficType: TrafficType; sessions: number }>();
  const locMap = new Map<string, { count: number; lat?: number; lng?: number }>();
  const monthlyMap = new Map<string, { sessions: number; pageViews: number }>();
  const dailyMap = new Map<string, { sessions: number; pageViews: number }>();

  let totalPageViews = 0;
  let activeVisitorsNow = 0;
  let todaySessions = 0;
  let activeCarts = 0;
  let checkingOutNow = 0;

  for (const r of allRows) {
    if (r.lastSeen >= threeMinAgo) {
      activeVisitorsNow += 1;
      if (r.inCart) activeCarts += 1;
      if (r.inCheckout) checkingOutNow += 1;
    }
    if (r.firstSeen >= oneDayAgo) todaySessions += 1;
  }

  for (const r of rows) {
    totalPageViews += r.pageViews;
    const dateKey = toIstDateKey(r.firstSeen);
    const monthKey = dateKey.slice(0, 7);
    const prevMonth = monthlyMap.get(monthKey) || { sessions: 0, pageViews: 0 };
    prevMonth.sessions += 1;
    prevMonth.pageViews += r.pageViews;
    monthlyMap.set(monthKey, prevMonth);
    const prevDay = dailyMap.get(dateKey) || { sessions: 0, pageViews: 0 };
    prevDay.sessions += 1;
    prevDay.pageViews += r.pageViews;
    dailyMap.set(dateKey, prevDay);
    byTrafficType[r.trafficType] = (byTrafficType[r.trafficType] || 0) + 1;
    const ck = `${r.channel}::${r.trafficType}`;
    const prev = channelMap.get(ck) || { channel: r.channel, trafficType: r.trafficType, sessions: 0 };
    prev.sessions += 1;
    channelMap.set(ck, prev);
    const loc = [r.city, r.region, r.country].filter(Boolean).join(", ") || "Unknown location";
    const geo = resolveGeoCoords({
      lat: r.lat,
      lng: r.lng,
      city: r.city,
      region: r.region,
      country: r.country,
    });
    const prevLoc = locMap.get(loc) || { count: 0, lat: geo?.lat, lng: geo?.lng };
    prevLoc.count += 1;
    locMap.set(loc, prevLoc);
  }

  return {
    totalTrackedSessions: rows.length,
    activeVisitorsNow,
    todaySessions,
    totalPageViews,
    activeCarts,
    checkingOutNow,
    byTrafficType,
    byChannel: Array.from(channelMap.values()).sort((a, b) => b.sessions - a.sessions),
    topLocations: Array.from(locMap.entries())
      .map(([name, info]) => ({ name, count: info.count, lat: info.lat, lng: info.lng }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    recentVisits: [...rows]
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, 16)
      .map((r) => {
        const geo = resolveGeoCoords({
          lat: r.lat,
          lng: r.lng,
          city: r.city,
          region: r.region,
          country: r.country,
        });
        return {
          sessionId: r.sessionId,
          path: r.path,
          channel: r.channel,
          location: [r.city, r.region, r.country].filter(Boolean).join(", ") || "Direct visitor",
          lat: geo?.lat,
          lng: geo?.lng,
          geoSource: r.geoSource,
          lastSeen: new Date(r.lastSeen).toISOString(),
          pageViews: r.pageViews,
          isMobile: r.isMobile,
          inCart: r.inCart,
          inCheckout: r.inCheckout,
          isLiveNow: r.lastSeen >= threeMinAgo,
        };
      }),
    liveMarkers: allRows
      .filter((r) => r.lastSeen >= oneDayAgo)
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, 60)
      .map((r): LiveMapMarker | null => {
        const geo = resolveGeoCoords({
          lat: r.lat,
          lng: r.lng,
          city: r.city,
          region: r.region,
          country: r.country,
        });
        if (!geo) return null;
        return {
          sessionId: r.sessionId,
          path: r.path,
          channel: r.channel,
          trafficType: r.trafficType,
          location: [r.city, r.region, r.country].filter(Boolean).join(", ") || "Direct visitor",
          city: r.city,
          region: r.region,
          country: r.country,
          lat: geo.lat,
          lng: geo.lng,
          geoSource: r.geoSource,
          isLiveNow: r.lastSeen >= threeMinAgo,
          inCart: r.inCart,
          inCheckout: r.inCheckout,
          pageViews: r.pageViews,
          isMobile: r.isMobile,
          lastSeen: new Date(r.lastSeen).toISOString(),
        };
      })
      .filter((m): m is LiveMapMarker => m !== null),
    monthlyBreakdown: Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([monthKey, val]) => ({
        monthKey,
        label: formatMonthLabel(monthKey),
        sessions: val.sessions,
        pageViews: val.pageViews,
      })),
    dailyBreakdown: Array.from(dailyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, val]) => ({
        date,
        sessions: val.sessions,
        pageViews: val.pageViews,
      })),
    appliedRange: startDate || endDate ? { startDate, endDate } : undefined,
  };
}
