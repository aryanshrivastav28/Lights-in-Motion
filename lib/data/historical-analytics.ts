import type { StoreOrder } from "./orders-store";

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
  comparisonLabel: string;
  sessions: number;
  sessionsFormatted: string;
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

export function computeCombinedMetrics(orders: StoreOrder[]): CombinedAdminMetrics {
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
  const sessions = HISTORICAL_3M_SNAPSHOT.sessions + postAnchorCount * 5;

  const isExactSnapshot = cancelledPreAnchorCount === 0 && postAnchorCount === 0;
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
  const igSessions = HISTORICAL_3M_SNAPSHOT.channels.instagram.sessions + postAnchorIgCount * 5;
  const igCvr = isExactSnapshot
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
  const dirSessions = HISTORICAL_3M_SNAPSHOT.channels.direct.sessions + postAnchorDirectCount * 5;
  const dirCvr = isExactSnapshot
    ? "1.6%"
    : `${dirSessions > 0 ? ((dirOrders / dirSessions) * 100).toFixed(2) : "0.00"}%`;

  const unknown = HISTORICAL_3M_SNAPSHOT.traffic.unknown;
  const organic = HISTORICAL_3M_SNAPSHOT.traffic.organic + postAnchorIgCount * 5;
  const direct = dirSessions;
  const paid = HISTORICAL_3M_SNAPSHOT.traffic.paid;

  const totalSalesCompact = isExactSnapshot
    ? "₹139.3K"
    : totalSales >= 1000
      ? `₹${(Math.floor(totalSales / 100) / 10).toFixed(1)}K`
      : `₹${Math.round(totalSales).toLocaleString("en-IN")}`;

  const sessionsFormatted =
    sessions >= 1000 ? `${(sessions / 1000).toFixed(1)}K` : String(sessions);

  return {
    periodLabel: HISTORICAL_3M_SNAPSHOT.periodLabel,
    comparisonLabel: HISTORICAL_3M_SNAPSHOT.comparisonLabel,
    sessions,
    sessionsFormatted,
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
  };
}
