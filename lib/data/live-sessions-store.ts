import { Pool } from "pg";
import { resolveWorkingPool } from "./cloud-store";

export type TrafficType = "organic" | "direct" | "paid" | "unknown";

export interface LiveSessionPing {
  sessionId: string;
  channel: string;
  trafficType: TrafficType;
  path: string;
  city?: string;
  region?: string;
  country?: string;
  inCart?: boolean;
  inCheckout?: boolean;
  isMobile?: boolean;
  isNewView?: boolean;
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
  topLocations: Array<{ name: string; count: number }>;
  recentVisits: Array<{
    sessionId: string;
    path: string;
    channel: string;
    location: string;
    lastSeen: string;
    pageViews: number;
    isMobile: boolean;
  }>;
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
  inCart: boolean;
  inCheckout: boolean;
  pageViews: number;
  isMobile: boolean;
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
      in_cart BOOLEAN NOT NULL DEFAULT FALSE,
      in_checkout BOOLEAN NOT NULL DEFAULT FALSE,
      page_views INTEGER NOT NULL DEFAULT 1,
      is_mobile BOOLEAN NOT NULL DEFAULT FALSE
    );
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
  const inCart = Boolean(ping.inCart);
  const inCheckout = Boolean(ping.inCheckout);
  const isMobile = Boolean(ping.isMobile);
  const pvIncrement = ping.isNewView ? 1 : 0;

  // Update local memory cache too
  const now = Date.now();
  const existing = globalForSessions.__limMemorySessions!.get(sid);
  if (existing) {
    globalForSessions.__limMemorySessions!.set(sid, {
      ...existing,
      lastSeen: now,
      path,
      city: city || existing.city,
      region: region || existing.region,
      country: country || existing.country,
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
        city, region, country, in_cart, in_checkout, page_views, is_mobile
      )
      VALUES ($1, NOW(), NOW(), $2, $3, $4, $5, $6, $7, $8, $9, 1, $10)
      ON CONFLICT (session_id)
      DO UPDATE SET
        last_seen = NOW(),
        path = EXCLUDED.path,
        city = COALESCE(NULLIF(EXCLUDED.city, ''), lim_live_sessions.city),
        region = COALESCE(NULLIF(EXCLUDED.region, ''), lim_live_sessions.region),
        country = COALESCE(NULLIF(EXCLUDED.country, ''), lim_live_sessions.country),
        in_cart = EXCLUDED.in_cart,
        in_checkout = EXCLUDED.in_checkout,
        is_mobile = EXCLUDED.is_mobile,
        page_views = lim_live_sessions.page_views + $11;
      `,
      [
        sid,
        channel,
        trafficType,
        path,
        city || null,
        region || null,
        country || null,
        inCart,
        inCheckout,
        isMobile,
        pvIncrement,
      ]
    );

    return { recorded: true, persistedToCloud: true };
  } catch (err) {
    console.warn("Postgres session write fallback:", (err as Error).message);
    return { recorded: true, persistedToCloud: false };
  }
}

export async function getLiveSessionStatsAsync(): Promise<LiveSessionStats> {
  const { pool } = await resolveWorkingPool();
  if (pool) {
    try {
      await ensureSessionsTable(pool);

      const [totalsRes, trafficRes, channelRes, locRes, recentRes] = await Promise.all([
        pool.query(`
          SELECT
            COUNT(*)::int AS total_sessions,
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes')::int AS active_now,
            COUNT(*) FILTER (WHERE first_seen >= NOW() - INTERVAL '24 hours')::int AS today_sessions,
            COALESCE(SUM(page_views), 0)::int AS total_page_views,
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes' AND in_cart = TRUE)::int AS active_carts,
            COUNT(*) FILTER (WHERE last_seen >= NOW() - INTERVAL '3 minutes' AND in_checkout = TRUE)::int AS checking_out
          FROM lim_live_sessions;
        `),
        pool.query(`
          SELECT traffic_type, COUNT(*)::int AS cnt
          FROM lim_live_sessions
          GROUP BY traffic_type;
        `),
        pool.query(`
          SELECT channel, traffic_type, COUNT(*)::int AS cnt
          FROM lim_live_sessions
          GROUP BY channel, traffic_type
          ORDER BY cnt DESC;
        `),
        pool.query(`
          SELECT
            COALESCE(NULLIF(CONCAT_WS(', ', NULLIF(city, ''), NULLIF(region, ''), NULLIF(country, '')), ''), 'Unknown location') AS loc_name,
            COUNT(*)::int AS cnt
          FROM lim_live_sessions
          GROUP BY loc_name
          ORDER BY cnt DESC
          LIMIT 8;
        `),
        pool.query(`
          SELECT session_id, path, channel, city, region, country, last_seen, page_views, is_mobile
          FROM lim_live_sessions
          ORDER BY last_seen DESC
          LIMIT 12;
        `),
      ]);

      const t = totalsRes.rows[0] || {};
      const byTrafficType = { organic: 0, direct: 0, paid: 0, unknown: 0 };
      for (const r of trafficRes.rows) {
        const key = r.traffic_type as TrafficType;
        if (key in byTrafficType) {
          byTrafficType[key] = Number(r.cnt) || 0;
        }
      }

      return {
        totalTrackedSessions: Number(t.total_sessions) || 0,
        activeVisitorsNow: Number(t.active_now) || 0,
        todaySessions: Number(t.today_sessions) || 0,
        totalPageViews: Number(t.total_page_views) || 0,
        activeCarts: Number(t.active_carts) || 0,
        checkingOutNow: Number(t.checking_out) || 0,
        byTrafficType,
        byChannel: channelRes.rows.map((r) => ({
          channel: String(r.channel),
          trafficType: (r.traffic_type as TrafficType) || "direct",
          sessions: Number(r.cnt) || 0,
        })),
        topLocations: locRes.rows.map((r) => ({
          name: String(r.loc_name),
          count: Number(r.cnt) || 0,
        })),
        recentVisits: recentRes.rows.map((r) => ({
          sessionId: String(r.session_id),
          path: String(r.path || "/"),
          channel: String(r.channel || "direct"),
          location:
            [r.city, r.region, r.country].filter(Boolean).join(", ") || "Direct visitor",
          lastSeen: new Date(r.last_seen).toISOString(),
          pageViews: Number(r.page_views) || 1,
          isMobile: Boolean(r.is_mobile),
        })),
      };
    } catch (err) {
      console.error("[LIVE SESSIONS QUERY ERROR]", err);
    }
  }

  // Fallback in-memory aggregation if no DB pool
  const rows = Array.from(globalForSessions.__limMemorySessions!.values());
  const threeMinAgo = Date.now() - 3 * 60 * 1000;
  const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const byTrafficType = { organic: 0, direct: 0, paid: 0, unknown: 0 };
  const channelMap = new Map<string, { channel: string; trafficType: TrafficType; sessions: number }>();
  const locMap = new Map<string, number>();

  let totalPageViews = 0;
  let activeVisitorsNow = 0;
  let todaySessions = 0;
  let activeCarts = 0;
  let checkingOutNow = 0;

  for (const r of rows) {
    totalPageViews += r.pageViews;
    if (r.lastSeen >= threeMinAgo) {
      activeVisitorsNow += 1;
      if (r.inCart) activeCarts += 1;
      if (r.inCheckout) checkingOutNow += 1;
    }
    if (r.firstSeen >= oneDayAgo) todaySessions += 1;
    byTrafficType[r.trafficType] = (byTrafficType[r.trafficType] || 0) + 1;
    const ck = `${r.channel}::${r.trafficType}`;
    const prev = channelMap.get(ck) || { channel: r.channel, trafficType: r.trafficType, sessions: 0 };
    prev.sessions += 1;
    channelMap.set(ck, prev);
    const loc = [r.city, r.region, r.country].filter(Boolean).join(", ") || "Unknown location";
    locMap.set(loc, (locMap.get(loc) || 0) + 1);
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
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
    recentVisits: [...rows]
      .sort((a, b) => b.lastSeen - a.lastSeen)
      .slice(0, 12)
      .map((r) => ({
        sessionId: r.sessionId,
        path: r.path,
        channel: r.channel,
        location: [r.city, r.region, r.country].filter(Boolean).join(", ") || "Direct visitor",
        lastSeen: new Date(r.lastSeen).toISOString(),
        pageViews: r.pageViews,
        isMobile: r.isMobile,
      })),
  };
}
