"use client";

import React, { useMemo, useState } from "react";
import {
  formatINR,
  type MarketingChannelRecord,
} from "@/lib/data/historical-analytics";

interface TopMarketingChannelsCardProps {
  channels: MarketingChannelRecord[];
  periodLabel: string;
}

export const TopMarketingChannelsCard: React.FC<TopMarketingChannelsCardProps> = ({
  channels,
  periodLabel,
}) => {
  const [filter, setFilter] = useState<"all" | "converting" | "organic" | "paid" | "unknown">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return channels.filter((c) => {
      if (filter === "converting" && c.sales <= 0 && c.orders <= 0) return false;
      if (filter === "organic" && c.trafficType !== "organic") return false;
      if (filter === "paid" && c.trafficType !== "paid") return false;
      if (filter === "unknown" && c.trafficType !== "unknown") return false;
      if (!q) return true;
      return c.channel.toLowerCase().includes(q) || c.trafficType.toLowerCase().includes(q);
    });
  }, [channels, filter, query]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (acc, c) => ({
        sales: acc.sales + c.sales,
        sessions: acc.sessions + c.sessions,
        orders: acc.orders + c.orders,
        newCustomers: acc.newCustomers + c.newCustomers,
      }),
      { sales: 0, sessions: 0, orders: 0, newCustomers: 0 }
    );
  }, [filtered]);

  return (
    <div
      id="top-marketing-channels"
      className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-black">
            Top performing marketing channels
          </h3>
          <p className="text-xs text-neutral-500 mt-0.5">
            Shopify last non-direct click attribution ({periodLabel}) •{" "}
            <strong className="text-black">₹{formatINR(summary.sales)}</strong> across{" "}
            <strong className="text-black">{summary.sessions.toLocaleString("en-IN")}</strong> sessions &amp;{" "}
            <strong className="text-black">{summary.orders}</strong> orders
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search channel..."
            className="px-3 py-1.5 text-xs rounded-lg border border-neutral-300 bg-neutral-50 focus:bg-white outline-none focus:border-black text-black"
          />
          <div className="flex items-center gap-1 bg-neutral-100 p-1 rounded-lg text-[11px] font-semibold">
            {(
              [
                { id: "all", label: `All (${channels.length})` },
                { id: "converting", label: "With Sales (8)" },
                { id: "organic", label: "Organic" },
                { id: "paid", label: "Paid" },
                { id: "unknown", label: "Unknown" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  filter === tab.id
                    ? "bg-white text-black shadow-2xs"
                    : "text-neutral-600 hover:text-black"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-neutral-200 rounded-xl">
        <table className="w-full text-left text-xs text-neutral-700">
          <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-semibold text-[11px]">
            <tr>
              <th className="py-2.5 px-3.5">Marketing channel</th>
              <th className="py-2.5 px-3.5">Traffic type</th>
              <th className="py-2.5 px-3.5 text-right">Total sales</th>
              <th className="py-2.5 px-3.5 text-right">Sessions</th>
              <th className="py-2.5 px-3.5 text-right">Orders</th>
              <th className="py-2.5 px-3.5 text-right">Conversion rate</th>
              <th className="py-2.5 px-3.5 text-right">Avg. order value</th>
              <th className="py-2.5 px-3.5 text-right">New customers</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-neutral-50/80 transition-colors">
                <td className="py-2.5 px-3.5 font-semibold text-black whitespace-nowrap">
                  <span>{row.channel}</span>
                  {row.impressions !== undefined && (
                    <span className="ml-2 text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                      {row.impressions} imp • {row.clicks} click • {(row.ctrPct || 0).toFixed(2)}% CTR
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3.5 whitespace-nowrap">
                  <span
                    className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                      row.trafficType === "paid"
                        ? "bg-fuchsia-50 text-fuchsia-700 border border-fuchsia-200"
                        : row.trafficType === "organic"
                          ? "bg-violet-50 text-violet-700 border border-violet-200"
                          : "bg-sky-50 text-sky-700 border border-sky-200"
                    }`}
                  >
                    {row.trafficType}
                  </span>
                </td>
                <td className="py-2.5 px-3.5 text-right font-bold text-black whitespace-nowrap">
                  {row.sales > 0 ? `₹${formatINR(row.sales)}` : "₹0.00"}
                </td>
                <td className="py-2.5 px-3.5 text-right font-medium text-neutral-700 whitespace-nowrap">
                  {row.sessions.toLocaleString("en-IN")}
                </td>
                <td className="py-2.5 px-3.5 text-right font-semibold text-black whitespace-nowrap">
                  {row.orders}
                </td>
                <td className="py-2.5 px-3.5 text-right font-mono text-neutral-600 whitespace-nowrap">
                  {row.sessions > 0 || row.conversionRatePct > 0
                    ? `${row.conversionRatePct.toFixed(2)}%`
                    : "0.00%"}
                </td>
                <td className="py-2.5 px-3.5 text-right text-neutral-700 whitespace-nowrap">
                  {row.aov > 0 ? `₹${formatINR(row.aov)}` : "₹0.00"}
                </td>
                <td className="py-2.5 px-3.5 text-right font-medium text-neutral-700 whitespace-nowrap">
                  {row.newCustomers}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default TopMarketingChannelsCard;
