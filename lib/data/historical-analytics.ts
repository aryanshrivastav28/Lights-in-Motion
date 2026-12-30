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

export function toIstDateString(input: string | number | Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(input));
  } catch {
    return new Date(input).toISOString().slice(0, 10);
  }
}

export function getIstTodayString(): string {
  return toIstDateString(Date.now());
}

export function formatShortDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatRangeDisplayLabel(startDate: string, endDate: string): string {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return `${startDate} – ${endDate}`;
  const startFmt = new Date(Date.UTC(sy, sm - 1, sd)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sy !== ey ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
  const endFmt = new Date(Date.UTC(ey, em - 1, ed)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  return startDate === endDate ? endFmt : `${startFmt} – ${endFmt}`;
}

export interface MonthlyAnalyticsRow {
  monthKey: string;
  label: string;
  startDate: string;
  endDate: string;
  sessions: number;
  ordersCount: number;
  fulfilledCount: number;
  sales: number;
  conversionRate: string;
  isImportedBaseline?: boolean;
}

export interface DailyAnalyticsRow {
  date: string;
  label: string;
  sessions: number;
  ordersCount: number;
  sales: number;
  conversionRate: string;
}

export interface RangeAnalyticsMetrics {
  isAllTime: boolean;
  periodLabel: string;
  channelsPeriodLabel: string;
  includesPreAnchorOverlap: boolean;
  grossSales: number;
  discounts: number;
  salesReversals: number;
  netSales: number;
  shippingCharges: number;
  totalSales: number;
  totalSalesCompact: string;
  totalOrdersCount: number;
  fulfilledCount: number;
  returningCustomerRatePct: number;
  avgOrderValue: number;
  sessions: number;
  sessionsFormatted: string;
  liveTrackedSessions: number;
  activeVisitorsNow: number;
  totalPageViews: number;
  conversionRate: string;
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
    sessions: number;
    sales: number;
    ordersCount: number;
  };
  traffic: {
    organic: number;
    unknown: number;
    direct: number;
    paid: number;
  };
  regionalSales: Array<{ state: string; orders: number; revenue: number; share: number }>;
  topSellingProducts: Array<{ title: string; units: number; revenue: number }>;
  monthlyRows: MonthlyAnalyticsRow[];
  dailyRows: DailyAnalyticsRow[];
  marketingChannels: MarketingChannelRecord[];
}

function isOrderFulfilled(o: StoreOrder): boolean {
  return (
    o.fulfillment.status === "Fulfilled" ||
    o.fulfillment.status === "In Transit" ||
    o.fulfillment.status === "Delivered" ||
    o.deliveryStatus === "Delivered" ||
    o.deliveryStatus === "In transit"
  );
}

function getMonthBounds(monthKey: string): { startDate: string; endDate: string; label: string } {
  const [y, m] = monthKey.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return {
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
    label,
  };
}

function buildMonthlyRows(
  orders: StoreOrder[],
  allTimeLiveStats?: LiveSessionStats | null
): MonthlyAnalyticsRow[] {
  const rows: MonthlyAnalyticsRow[] = [];

  // 1. Historical Sep 1 - Dec 5, 2026 baseline row (reflecting any cancelled pre-anchor orders)
  let cancelledPreCount = 0;
  let cancelledPreSales = 0;
  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    const isPreAnchor = !Number.isFinite(ts) || ts <= HISTORICAL_IMPORT_ANCHOR_MS;
    if (isPreAnchor && isOrderCancelled(o)) {
      cancelledPreCount += 1;
      cancelledPreSales += o.total;
    }
  }
  const baseOrders = Math.max(0, HISTORICAL_3M_SNAPSHOT.ordersCount - cancelledPreCount);
  const baseSales = Math.max(0, Number((HISTORICAL_3M_SNAPSHOT.totalSales - cancelledPreSales).toFixed(2)));
  const baseSessions = HISTORICAL_3M_SNAPSHOT.sessions;
  rows.push({
    monthKey: "historical-sep-dec5",
    label: "Sep 1 – Dec 5, 2026 (Shopify Import)",
    startDate: "2026-09-01",
    endDate: "2026-12-05",
    sessions: baseSessions,
    ordersCount: baseOrders,
    fulfilledCount: baseOrders,
    sales: baseSales,
    conversionRate: baseSessions > 0 ? `${((baseOrders / baseSessions) * 100).toFixed(2)}%` : "0.00%",
    isImportedBaseline: true,
  });

  // 2. Live monthly aggregation from Dec 2026 onwards
  const monthOrderMap = new Map<string, { orders: number; fulfilled: number; sales: number }>();
  for (const o of orders) {
    const ts = new Date(o.createdAt).getTime();
    if (!Number.isFinite(ts) || ts <= HISTORICAL_IMPORT_ANCHOR_MS) continue;
    if (isOrderCancelled(o)) continue;
    const mk = toIstDateString(ts).slice(0, 7);
    const prev = monthOrderMap.get(mk) || { orders: 0, fulfilled: 0, sales: 0 };
    prev.orders += 1;
    if (isOrderFulfilled(o)) prev.fulfilled += 1;
    prev.sales = Number((prev.sales + o.total).toFixed(2));
    monthOrderMap.set(mk, prev);
  }

  const monthSessionMap = new Map<string, number>();
  for (const m of allTimeLiveStats?.monthlyBreakdown || []) {
    monthSessionMap.set(m.monthKey, (monthSessionMap.get(m.monthKey) || 0) + m.sessions);
  }

  const currentMonthKey = getIstTodayString().slice(0, 7);
  const monthKeys = new Set<string>([
    "2026-12",
    currentMonthKey,
    ...Array.from(monthOrderMap.keys()),
    ...Array.from(monthSessionMap.keys()),
  ]);

  const sortedKeys = Array.from(monthKeys).sort((a, b) => b.localeCompare(a));
  for (const mk of sortedKeys) {
    if (mk < "2026-12") continue;
    const bounds = getMonthBounds(mk);
    const ord = monthOrderMap.get(mk) || { orders: 0, fulfilled: 0, sales: 0 };
    const sess = monthSessionMap.get(mk) || 0;
    rows.push({
      monthKey: mk,
      label: mk === "2026-12" ? "December 2026 (Live from Dec 5)" : bounds.label,
      startDate: mk === "2026-12" ? "2026-12-05" : bounds.startDate,
      endDate: bounds.endDate,
      sessions: sess,
      ordersCount: ord.orders,
      fulfilledCount: ord.fulfilled,
      sales: ord.sales,
      conversionRate: sess > 0 ? `${((ord.orders / sess) * 100).toFixed(2)}%` : "0.00%",
    });
  }

  return rows;
}

function buildDailyRows(
  orders: StoreOrder[],
  liveStats?: LiveSessionStats | null,
  startDate?: string,
  endDate?: string
): DailyAnalyticsRow[] {
  const dayMap = new Map<string, { sessions: number; ordersCount: number; sales: number }>();

  for (const d of liveStats?.dailyBreakdown || []) {
    if (!d.date) continue;
    if (startDate && d.date < startDate) continue;
    if (endDate && d.date > endDate) continue;
    const prev = dayMap.get(d.date) || { sessions: 0, ordersCount: 0, sales: 0 };
    prev.sessions += d.sessions;
    dayMap.set(d.date, prev);
  }

  for (const o of orders) {
    if (isOrderCancelled(o)) continue;
    const ts = new Date(o.createdAt).getTime();
    if (!Number.isFinite(ts)) continue;
    const dateKey = toIstDateString(ts);
    if (startDate && dateKey < startDate) continue;
    if (endDate && dateKey > endDate) continue;
    const prev = dayMap.get(dateKey) || { sessions: 0, ordersCount: 0, sales: 0 };
    prev.ordersCount += 1;
    prev.sales = Number((prev.sales + o.total).toFixed(2));
    dayMap.set(dateKey, prev);
  }

  // Fill continuous calendar days when a bounded range <= 62 days is requested so every day shows cleanly
  if (startDate && endDate) {
    const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
    const diffDays = Math.round((endMs - startMs) / (24 * 60 * 60 * 1000));
    if (Number.isFinite(diffDays) && diffDays >= 0 && diffDays <= 62) {
      for (let i = 0; i <= diffDays; i++) {
        const key = new Date(startMs + i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
        if (!dayMap.has(key)) {
          dayMap.set(key, { sessions: 0, ordersCount: 0, sales: 0 });
        }
      }
    }
  }

  return Array.from(dayMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 62)
    .map(([date, v]) => ({
      date,
      label: formatShortDateLabel(date),
      sessions: v.sessions,
      ordersCount: v.ordersCount,
      sales: v.sales,
      conversionRate: v.sessions > 0 ? `${((v.ordersCount / v.sessions) * 100).toFixed(2)}%` : "0.00%",
    }));
}

export function computeRangeAnalyticsMetrics(params: {
  orders: StoreOrder[];
  allTimeLiveStats?: LiveSessionStats | null;
  rangeLiveStats?: LiveSessionStats | null;
  startDate?: string;
  endDate?: string;
}): RangeAnalyticsMetrics {
  const { orders, allTimeLiveStats, rangeLiveStats, startDate, endDate } = params;
  const isAllTime = !startDate && !endDate;
  const monthlyRows = buildMonthlyRows(orders, allTimeLiveStats);

  // Customer frequency map across all non-cancelled orders for returning rate
  const customerOrderCounts = new Map<string, number>();
  for (const o of orders) {
    if (isOrderCancelled(o)) continue;
    const key = (o.customer.email || o.customer.phone || "").trim().toLowerCase();
    if (!key) continue;
    customerOrderCounts.set(key, (customerOrderCounts.get(key) || 0) + 1);
  }

  if (isAllTime) {
    const combined = computeCombinedMetrics(orders, allTimeLiveStats);
    const activeOrders = orders.filter((o) => !isOrderCancelled(o));
    const fulfilledCount = activeOrders.filter(isOrderFulfilled).length;

    const rangeCusts = new Set<string>();
    let returningCusts = 0;
    for (const o of activeOrders) {
      const key = (o.customer.email || o.customer.phone || "").trim().toLowerCase();
      if (key && !rangeCusts.has(key)) {
        rangeCusts.add(key);
        if ((customerOrderCounts.get(key) || 0) > 1) returningCusts += 1;
      }
    }

    const stateMap = new Map<string, { orders: number; revenue: number }>();
    const prodMap = new Map<string, { title: string; units: number; revenue: number }>();
    let discounts = 0;
    let shippingCharges = 0;
    let salesReversals = 0;
    for (const o of orders) {
      if (isOrderCancelled(o)) {
        salesReversals += o.total;
        continue;
      }
      discounts += Number(o.discount || 0);
      shippingCharges += Number(o.shipping || 0);
      const st = o.delivery.state || "Other";
      const prevSt = stateMap.get(st) || { orders: 0, revenue: 0 };
      stateMap.set(st, { orders: prevSt.orders + 1, revenue: prevSt.revenue + o.total });
      for (const it of o.items) {
        const prevProd = prodMap.get(it.title) || { title: it.title, units: 0, revenue: 0 };
        prodMap.set(it.title, {
          title: it.title,
          units: prevProd.units + it.quantity,
          revenue: prevProd.revenue + it.price * it.quantity,
        });
      }
    }

    const regionalSales = Array.from(stateMap.entries())
      .map(([state, data]) => ({
        state,
        ...data,
        share: combined.totalSales > 0 ? Math.round((data.revenue / combined.totalSales) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const topSellingProducts = Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue);
    const todayFmt = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });

    return {
      isAllTime: true,
      periodLabel: `Every Month (Sep 1, 2026 – ${todayFmt})`,
      channelsPeriodLabel: `Sep 6, 2026 – ${todayFmt}`,
      includesPreAnchorOverlap: false,
      grossSales: Number((combined.totalSales + discounts).toFixed(2)),
      discounts: Number(discounts.toFixed(2)),
      salesReversals: Number(salesReversals.toFixed(2)),
      netSales: Number((combined.totalSales - shippingCharges).toFixed(2)),
      shippingCharges: Number(shippingCharges.toFixed(2)),
      totalSales: combined.totalSales,
      totalSalesCompact: combined.totalSalesCompact,
      totalOrdersCount: combined.totalOrdersCount,
      fulfilledCount,
      returningCustomerRatePct:
        rangeCusts.size > 0 ? Math.round((returningCusts / rangeCusts.size) * 100) : 0,
      avgOrderValue: combined.avgOrderValue,
      sessions: combined.sessions,
      sessionsFormatted: combined.sessionsFormatted,
      liveTrackedSessions: combined.liveTrackedSessions,
      activeVisitorsNow: combined.activeVisitorsNow,
      totalPageViews: combined.totalPageViews,
      conversionRate: combined.conversionRate,
      instagram: combined.instagram,
      direct: combined.direct,
      otherChannel: {
        sessions: combined.traffic.organic + combined.traffic.unknown,
        sales: combined.otherChannel.sales,
        ordersCount: combined.otherChannel.ordersCount,
      },
      traffic: {
        organic: combined.traffic.organic,
        unknown: combined.traffic.unknown,
        direct: combined.traffic.direct,
        paid: combined.traffic.paid,
      },
      regionalSales,
      topSellingProducts,
      monthlyRows,
      dailyRows: buildDailyRows(orders, allTimeLiveStats),
      marketingChannels: combined.marketingChannels,
    };
  }

  // Bounded / Custom date range [startDate, endDate] in IST
  const effectiveStart = startDate || "2026-09-01";
  const effectiveEnd = endDate || getIstTodayString();
  const includesPreAnchorOverlap = effectiveStart <= "2026-12-05";

  const stats = rangeLiveStats ?? allTimeLiveStats;
  const sessions = stats?.totalTrackedSessions || 0;
  const activeVisitorsNow = stats?.activeVisitorsNow || 0;
  const totalPageViews = stats?.totalPageViews || 0;

  const ordersInRange = orders.filter((o) => {
    const ts = new Date(o.createdAt).getTime();
    if (!Number.isFinite(ts)) return false;
    const dk = toIstDateString(ts);
    return dk >= effectiveStart && dk <= effectiveEnd;
  });

  const activeInRange = ordersInRange.filter((o) => !isOrderCancelled(o));
  const cancelledInRange = ordersInRange.filter(isOrderCancelled);

  const totalSales = Number(activeInRange.reduce((s, o) => s + o.total, 0).toFixed(2));
  const discounts = Number(activeInRange.reduce((s, o) => s + Number(o.discount || 0), 0).toFixed(2));
  const shippingCharges = Number(activeInRange.reduce((s, o) => s + Number(o.shipping || 0), 0).toFixed(2));
  const salesReversals = Number(cancelledInRange.reduce((s, o) => s + o.total, 0).toFixed(2));
  const grossSales = Number((totalSales + discounts).toFixed(2));
  const netSales = Number((totalSales - shippingCharges).toFixed(2));
  const totalOrdersCount = activeInRange.length;
  const fulfilledCount = activeInRange.filter(isOrderFulfilled).length;

  const rangeCusts = new Set<string>();
  let returningCusts = 0;
  for (const o of activeInRange) {
    const key = (o.customer.email || o.customer.phone || "").trim().toLowerCase();
    if (key && !rangeCusts.has(key)) {
      rangeCusts.add(key);
      if ((customerOrderCounts.get(key) || 0) > 1) returningCusts += 1;
    }
  }

  let igSales = 0;
  let igOrders = 0;
  let dirSales = 0;
  let dirOrders = 0;
  const stateMap = new Map<string, { orders: number; revenue: number }>();
  const prodMap = new Map<string, { title: string; units: number; revenue: number }>();

  for (const o of activeInRange) {
    if (isInstagramReferrer(o)) {
      igOrders += 1;
      igSales += o.total;
    } else {
      dirOrders += 1;
      dirSales += o.total;
    }
    const st = o.delivery.state || "Other";
    const prevSt = stateMap.get(st) || { orders: 0, revenue: 0 };
    stateMap.set(st, { orders: prevSt.orders + 1, revenue: prevSt.revenue + o.total });
    for (const it of o.items) {
      const prevProd = prodMap.get(it.title) || { title: it.title, units: 0, revenue: 0 };
      prodMap.set(it.title, {
        title: it.title,
        units: prevProd.units + it.quantity,
        revenue: prevProd.revenue + it.price * it.quantity,
      });
    }
  }

  const byChannel = stats?.byChannel || [];
  const igSessions = byChannel
    .filter((c) => c.channel === "instagram")
    .reduce((s, c) => s + c.sessions, 0);
  const dirSessions = byChannel
    .filter((c) => c.channel === "direct")
    .reduce((s, c) => s + c.sessions, 0);
  const byTraffic = stats?.byTrafficType || { organic: 0, direct: 0, paid: 0, unknown: 0 };

  const marketingChannels: MarketingChannelRecord[] = byChannel.map((c) => {
    const isIg = c.channel === "instagram" && c.trafficType === "organic";
    const chOrders = isIg ? igOrders : c.channel === "direct" ? dirOrders : 0;
    const chSales = isIg ? igSales : c.channel === "direct" ? dirSales : 0;
    return {
      id: `${c.channel}-${c.trafficType}`,
      channel: c.channel,
      trafficType: c.trafficType === "paid" ? "paid" : c.trafficType === "organic" ? "organic" : "unknown",
      sales: Number(chSales.toFixed(2)),
      sessions: c.sessions,
      orders: chOrders,
      conversionRatePct: c.sessions > 0 ? (chOrders / c.sessions) * 100 : 0,
      aov: chOrders > 0 ? chSales / chOrders : 0,
      newCustomers: chOrders,
      returningCustomers: 0,
    };
  });

  const totalSalesCompact =
    totalSales >= 1000
      ? `₹${(Math.floor(totalSales / 100) / 10).toFixed(1)}K`
      : `₹${Math.round(totalSales).toLocaleString("en-IN")}`;

  const label = formatRangeDisplayLabel(effectiveStart, effectiveEnd);
  return {
    isAllTime: false,
    periodLabel: label,
    channelsPeriodLabel: label,
    includesPreAnchorOverlap,
    grossSales,
    discounts,
    salesReversals,
    netSales,
    shippingCharges,
    totalSales,
    totalSalesCompact,
    totalOrdersCount,
    fulfilledCount,
    returningCustomerRatePct:
      rangeCusts.size > 0 ? Math.round((returningCusts / rangeCusts.size) * 100) : 0,
    avgOrderValue: totalOrdersCount > 0 ? Math.round(totalSales / totalOrdersCount) : 0,
    sessions,
    sessionsFormatted: sessions.toLocaleString("en-IN"),
    liveTrackedSessions: sessions,
    activeVisitorsNow,
    totalPageViews,
    conversionRate:
      sessions > 0 ? `${((totalOrdersCount / sessions) * 100).toFixed(2)}%` : "0.00%",
    instagram: {
      sessions: igSessions,
      sales: Number(igSales.toFixed(2)),
      ordersCount: igOrders,
      conversionRate:
        igSessions > 0 ? `${((igOrders / igSessions) * 100).toFixed(2)}%` : "0.00%",
    },
    direct: {
      sessions: dirSessions,
      sales: Number(dirSales.toFixed(2)),
      ordersCount: dirOrders,
      conversionRate:
        dirSessions > 0 ? `${((dirOrders / dirSessions) * 100).toFixed(2)}%` : "0.00%",
    },
    otherChannel: {
      sessions: Math.max(0, sessions - igSessions - dirSessions),
      sales: 0,
      ordersCount: 0,
    },
    traffic: {
      organic: byTraffic.organic,
      unknown: byTraffic.unknown,
      direct: byTraffic.direct,
      paid: byTraffic.paid,
    },
    regionalSales: Array.from(stateMap.entries())
      .map(([state, data]) => ({
        state,
        ...data,
        share: totalSales > 0 ? Math.round((data.revenue / totalSales) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue),
    topSellingProducts: Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue),
    monthlyRows,
    dailyRows: buildDailyRows(orders, stats, effectiveStart, effectiveEnd),
    marketingChannels,
  };
}
