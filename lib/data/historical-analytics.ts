import type { StoreOrder } from "./orders-store";
import type { LiveSessionStats } from "./live-sessions-store";

export interface MarketingChannelRecord {
  id: string;
  channel: string;
  trafficType: "organic" | "unknown" | "paid";
  sales: number;
  sessions: number;
  orders: number;
  conversionRatePct: number;
  aov: number;
  newCustomers: number;
  returningCustomers: number;
  impressions?: number;
  clicks?: number;
  ctrPct?: number;
}

/**
 * Exact 23-row Shopify export:
 * "Top performing marketing channels - 2026-09-06 - 2026-12-05.csv"
 * Attributed sales sum = ₹100,970.80 (matches total marketing-attributed sales).
 */
export const TOP_PERFORMING_MARKETING_CHANNELS: MarketingChannelRecord[] = [
  {
    id: "instagram-organic",
    channel: "instagram",
    trafficType: "organic",
    sales: 45321.4,
    sessions: 3651,
    orders: 32,
    conversionRatePct: 0.8764721993974253,
    aov: 1459.075,
    newCustomers: 32,
    returningCustomers: 0,
  },
  {
    id: "instagram-unknown",
    channel: "instagram",
    trafficType: "unknown",
    sales: 35280,
    sessions: 5994,
    orders: 23,
    conversionRatePct: 0.38371705038371703,
    aov: 1375.709,
    newCustomers: 23,
    returningCustomers: 0,
  },
  {
    id: "meta_ads-paid",
    channel: "meta_ads",
    trafficType: "paid",
    sales: 7447,
    sessions: 280,
    orders: 3,
    conversionRatePct: 1.0714285714285714,
    aov: 2482.333,
    newCustomers: 3,
    returningCustomers: 0,
  },
  {
    id: "shopify-organic",
    channel: "shopify",
    trafficType: "organic",
    sales: 5047,
    sessions: 5,
    orders: 5,
    conversionRatePct: 100,
    aov: 979.4,
    newCustomers: 5,
    returningCustomers: 0,
  },
  {
    id: "unknown-unknown",
    channel: "unknown",
    trafficType: "unknown",
    sales: 3498,
    sessions: 22,
    orders: 3,
    conversionRatePct: 13.636363636363635,
    aov: 1099.333,
    newCustomers: 3,
    returningCustomers: 0,
  },
  {
    id: "shiprocket-organic",
    channel: "shiprocket",
    trafficType: "organic",
    sales: 1799,
    sessions: 12,
    orders: 1,
    conversionRatePct: 8.333333333333334,
    aov: 1799,
    newCustomers: 1,
    returningCustomers: 0,
  },
  {
    id: "wl-organic",
    channel: "wl",
    trafficType: "organic",
    sales: 1499,
    sessions: 39,
    orders: 1,
    conversionRatePct: 2.564102564102564,
    aov: 1499,
    newCustomers: 1,
    returningCustomers: 0,
  },
  {
    id: "unattributed-unknown",
    channel: "unattributed",
    trafficType: "unknown",
    sales: 1079.4,
    sessions: 40,
    orders: 1,
    conversionRatePct: 2.5,
    aov: 1079.4,
    newCustomers: 1,
    returningCustomers: 0,
  },
  {
    id: "facebook-paid",
    channel: "facebook",
    trafficType: "paid",
    sales: 0,
    sessions: 478,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "instagram-paid",
    channel: "instagram",
    trafficType: "paid",
    sales: 0,
    sessions: 290,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "facebook-unknown",
    channel: "facebook",
    trafficType: "unknown",
    sales: 0,
    sessions: 38,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "wishlink-organic",
    channel: "wishlink",
    trafficType: "organic",
    sales: 0,
    sessions: 15,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "facebook-organic",
    channel: "facebook",
    trafficType: "organic",
    sales: 0,
    sessions: 14,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "bing-organic",
    channel: "bing",
    trafficType: "organic",
    sales: 0,
    sessions: 11,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "google-unknown",
    channel: "google",
    trafficType: "unknown",
    sales: 0,
    sessions: 9,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "google-organic",
    channel: "google",
    trafficType: "organic",
    sales: 0,
    sessions: 5,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "ad-unknown",
    channel: "ad",
    trafficType: "unknown",
    sales: 0,
    sessions: 2,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "gmail-unknown",
    channel: "gmail",
    trafficType: "unknown",
    sales: 0,
    sessions: 2,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "gmail-paid",
    channel: "gmail",
    trafficType: "paid",
    sales: 0,
    sessions: 2,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "shopify_email-paid",
    channel: "shopify_email",
    trafficType: "paid",
    sales: 0,
    sessions: 1,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
    impressions: 19,
    clicks: 1,
    ctrPct: 5.263157894736842,
  },
  {
    id: "chatgpt.com-unknown",
    channel: "chatgpt.com",
    trafficType: "unknown",
    sales: 0,
    sessions: 1,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "duckduckgo-organic",
    channel: "duckduckgo",
    trafficType: "organic",
    sales: 0,
    sessions: 1,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
  {
    id: "chatgpt-organic",
    channel: "chatgpt",
    trafficType: "organic",
    sales: 0,
    sessions: 0,
    orders: 0,
    conversionRatePct: 0,
    aov: 0,
    newCustomers: 0,
    returningCustomers: 0,
  },
];

/**
 * Imported 3-month Shopify store snapshot (Sep 1 – Dec 5, 2026).
 * Anchored right before live additions after 2026-12-05T01:00:00+05:30 so:
 * - Current dashboard displays exact imported totals (₹139,398.80, 99 orders, 12.1K sessions, 0.86% CVR).
 * - Cancelling any existing pre-anchor order (#1001/#1002) deducts its revenue/count cleanly.
 * - Any brand-new post-anchor orders add cleanly on top.
 */
export const HISTORICAL_IMPORT_ANCHOR_MS = new Date("2026-12-04T19:30:00.000Z").getTime();

export const HISTORICAL_3M_SNAPSHOT = {
  periodLabel: "Sep 1 – Dec 5, 2026",
  channelsPeriodLabel: "Sep 6 – Dec 5, 2026",
  comparisonLabel: "May 28 – Aug 31, 2026",
  sessions: 12100,
  totalSales: 139398.8,
  marketingAttributedSales: 100970.8,
  ordersCount: 99,
  conversionRatePct: 0.86,
  traffic: {
    unknown: 6108,
    organic: 3753,
    direct: 1802,
    paid: 1051,
  },
  channels: {
    instagram: {
      sessions: 10131,
      sales: 82100.4,
      ordersCount: 56,
      conversionRatePct: 0.55,
    },
    direct: {
      sessions: 1802,
      sales: 36779.0,
      ordersCount: 29,
      conversionRatePct: 1.6,
    },
    other: {
      sales: 20519.4,
      ordersCount: 14,
    },
  },
  monthlySeries: [
    { label: "Sep", value: 32000, inProgress: false },
    { label: "Oct", value: 23500, inProgress: false },
    { label: "Nov", value: 42800, inProgress: false },
    { label: "Dec", value: 2670.8, inProgress: true },
  ],
};

export interface CombinedAdminMetrics {
  periodLabel: string;
  channelsPeriodLabel: string;
  comparisonLabel: string;
  sessions: number;
  sessionsFormatted: string;
  liveTrackedSessions: number;
  activeVisitorsNow: number;
  todaySessions: number;
  totalPageViews: number;
  totalSales: number;
  totalSalesCompact: string;
  marketingSales: number;
  marketingSharePct: number;
  totalOrdersCount: number;
  avgOrderValue: number;
  conversionRate: string;
  traffic: {
    unknown: number;
    organic: number;
    direct: number;
    paid: number;
    total: number;
  };
  instagram: {
    sessions: number;
    sales: number;
    ordersCount: number;
    conversionRate: string;
  };
  direct: {
    sessions: number;
    sales: number;
    ordersCount: number;
    conversionRate: string;
  };
  otherChannel: {
    sales: number;
    ordersCount: number;
  };
  marketingChannels: MarketingChannelRecord[];
}

function isOrderCancelled(o: StoreOrder): boolean {
  return Boolean(o.cancelled || o.fulfillment?.status === "Cancelled");
}

function isInstagramReferrer(o: StoreOrder): boolean {
  return Boolean(o.referrer?.toLowerCase().includes("instagram"));
}

export function formatINR(amount: number, decimals = 2): string {
  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function computeCombinedMetrics(
  orders: StoreOrder[],
  liveStats?: LiveSessionStats | null
): CombinedAdminMetrics {
  let cancelledPreAnchorSales = 0;
  let cancelledPreAnchorCount = 0;
  let cancelledPreAnchorIgSales = 0;
  let cancelledPreAnchorIgCount = 0;
  let cancelledPreAnchorDirectSales = 0;
  let cancelledPreAnchorDirectCount = 0;

  let postAnchorSales = 0;
  let postAnchorCount = 0;
  let postAnchorIgSales = 0;
  let postAnchorIgCount = 0;
  let postAnchorDirectSales = 0;
  let postAnchorDirectCount = 0;

  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    const isPreAnchor = !Number.isFinite(ts) || ts <= HISTORICAL_IMPORT_ANCHOR_MS;
    const cancelled = isOrderCancelled(o);
    const isIg = isInstagramReferrer(o);

    if (isPreAnchor && cancelled) {
      cancelledPreAnchorCount += 1;
      cancelledPreAnchorSales += o.total;
      if (isIg) {
        cancelledPreAnchorIgCount += 1;
        cancelledPreAnchorIgSales += o.total;
      } else {
        cancelledPreAnchorDirectCount += 1;
        cancelledPreAnchorDirectSales += o.total;
      }
    } else if (!isPreAnchor && !cancelled) {
      postAnchorCount += 1;
      postAnchorSales += o.total;
      if (isIg) {
        postAnchorIgCount += 1;
        postAnchorIgSales += o.total;
      } else {
        postAnchorDirectCount += 1;
        postAnchorDirectSales += o.total;
      }
    }
  }

  const liveTotal = liveStats?.totalTrackedSessions || 0;
  const liveByTraffic = liveStats?.byTrafficType || {
    organic: 0,
    direct: 0,
    paid: 0,
    unknown: 0,
  };
  const liveByChannel = liveStats?.byChannel || [];

  const liveIgSessions = liveByChannel
    .filter((c) => c.channel === "instagram")
    .reduce((sum, c) => sum + c.sessions, 0);
  const liveDirectSessions = liveByChannel
    .filter((c) => c.channel === "direct")
    .reduce((sum, c) => sum + c.sessions, 0);

  const totalSales = Math.max(
    0,
    Number((HISTORICAL_3M_SNAPSHOT.totalSales - cancelledPreAnchorSales + postAnchorSales).toFixed(2))
  );
  const totalOrdersCount = Math.max(
    0,
    HISTORICAL_3M_SNAPSHOT.ordersCount - cancelledPreAnchorCount + postAnchorCount
  );
  const marketingSales = Math.max(
    0,
    Number(
      (
        HISTORICAL_3M_SNAPSHOT.marketingAttributedSales -
        cancelledPreAnchorIgSales +
        postAnchorIgSales
      ).toFixed(2)
    )
  );
  const sessions = HISTORICAL_3M_SNAPSHOT.sessions + liveTotal;

  const isExactSnapshot =
    cancelledPreAnchorCount === 0 && postAnchorCount === 0 && liveTotal === 0;
  const conversionRateNum = isExactSnapshot
    ? HISTORICAL_3M_SNAPSHOT.conversionRatePct
    : sessions > 0
      ? Number(((totalOrdersCount / sessions) * 100).toFixed(2))
      : 0;

  const igOrders = Math.max(
    0,
    HISTORICAL_3M_SNAPSHOT.channels.instagram.ordersCount -
      cancelledPreAnchorIgCount +
      postAnchorIgCount
  );
  const igSales = Math.max(
    0,
    Number(
      (
        HISTORICAL_3M_SNAPSHOT.channels.instagram.sales -
        cancelledPreAnchorIgSales +
        postAnchorIgSales
      ).toFixed(2)
    )
  );
  const igSessions = HISTORICAL_3M_SNAPSHOT.channels.instagram.sessions + liveIgSessions;
  const igCvr =
    isExactSnapshot || (cancelledPreAnchorIgCount === 0 && postAnchorIgCount === 0 && liveIgSessions === 0)
      ? "0.55%"
      : `${igSessions > 0 ? ((igOrders / igSessions) * 100).toFixed(2) : "0.00"}%`;

  const dirOrders = Math.max(
    0,
    HISTORICAL_3M_SNAPSHOT.channels.direct.ordersCount -
      cancelledPreAnchorDirectCount +
      postAnchorDirectCount
  );
  const dirSales = Math.max(
    0,
    Number(
      (
        HISTORICAL_3M_SNAPSHOT.channels.direct.sales -
        cancelledPreAnchorDirectSales +
        postAnchorDirectSales
      ).toFixed(2)
    )
  );
  const dirSessions = HISTORICAL_3M_SNAPSHOT.channels.direct.sessions + liveDirectSessions;
  const dirCvr =
    isExactSnapshot || (cancelledPreAnchorDirectCount === 0 && postAnchorDirectCount === 0 && liveDirectSessions === 0)
      ? "1.6%"
      : `${dirSessions > 0 ? ((dirOrders / dirSessions) * 100).toFixed(2) : "0.00"}%`;

  const unknown = HISTORICAL_3M_SNAPSHOT.traffic.unknown + liveByTraffic.unknown;
  const organic = HISTORICAL_3M_SNAPSHOT.traffic.organic + liveByTraffic.organic;
  const direct = HISTORICAL_3M_SNAPSHOT.traffic.direct + liveByTraffic.direct;
  const paid = HISTORICAL_3M_SNAPSHOT.traffic.paid + liveByTraffic.paid;

  const totalSalesCompact =
    cancelledPreAnchorCount === 0 && postAnchorCount === 0
      ? "₹139.3K"
      : totalSales >= 1000
        ? `₹${(Math.floor(totalSales / 100) / 10).toFixed(1)}K`
        : `₹${Math.round(totalSales).toLocaleString("en-IN")}`;

  const sessionsFormatted =
    liveTotal > 0
      ? sessions.toLocaleString("en-IN")
      : sessions >= 1000
        ? `${(sessions / 1000).toFixed(1)}K`
        : String(sessions);

  // Merge real live channel sessions (and post-anchor orders) onto marketing channels cleanly
  const liveChannelLookup = new Map<string, number>();
  for (const lc of liveByChannel) {
    const key = `${lc.channel}::${lc.trafficType}`;
    liveChannelLookup.set(key, (liveChannelLookup.get(key) || 0) + lc.sessions);
  }

  const marketingChannels = TOP_PERFORMING_MARKETING_CHANNELS.map((row) => {
    const liveSess =
      liveChannelLookup.get(`${row.channel}::${row.trafficType}`) || 0;
    const isIgOrg = row.id === "instagram-organic";
    const extraSales = isIgOrg ? postAnchorIgSales : 0;
    const extraOrders = isIgOrg ? postAnchorIgCount : 0;

    if (liveSess === 0 && extraOrders === 0) return row;

    const nextSales = Number((row.sales + extraSales).toFixed(2));
    const nextOrders = row.orders + extraOrders;
    const nextSessions = row.sessions + liveSess;
    return {
      ...row,
      sales: nextSales,
      orders: nextOrders,
      sessions: nextSessions,
      newCustomers: row.newCustomers + extraOrders,
      aov: nextOrders > 0 ? nextSales / nextOrders : 0,
      conversionRatePct: nextSessions > 0 ? (nextOrders / nextSessions) * 100 : 0,
    };
  });

  return {
    periodLabel: HISTORICAL_3M_SNAPSHOT.periodLabel,
    channelsPeriodLabel: HISTORICAL_3M_SNAPSHOT.channelsPeriodLabel,
    comparisonLabel: HISTORICAL_3M_SNAPSHOT.comparisonLabel,
    sessions,
    sessionsFormatted,
    liveTrackedSessions: liveTotal,
    activeVisitorsNow: liveStats?.activeVisitorsNow || 0,
    todaySessions: liveStats?.todaySessions || 0,
    totalPageViews: liveStats?.totalPageViews || 0,
    totalSales,
    totalSalesCompact,
    marketingSales,
    marketingSharePct:
      totalSales > 0 ? Math.min(100, Math.round((marketingSales / totalSales) * 100)) : 0,
    totalOrdersCount,
    avgOrderValue: totalOrdersCount > 0 ? Math.round(totalSales / totalOrdersCount) : 0,
    conversionRate: `${conversionRateNum}%`,
    traffic: {
      unknown,
      organic,
      direct,
      paid,
      total: unknown + organic + direct + paid,
    },
    instagram: {
      sessions: igSessions,
      sales: igSales,
      ordersCount: igOrders,
      conversionRate: igCvr,
    },
    direct: {
      sessions: dirSessions,
      sales: dirSales,
      ordersCount: dirOrders,
      conversionRate: dirCvr,
    },
    otherChannel: {
      sales: HISTORICAL_3M_SNAPSHOT.channels.other.sales,
      ordersCount: HISTORICAL_3M_SNAPSHOT.channels.other.ordersCount,
    },
    marketingChannels,
  };
}
