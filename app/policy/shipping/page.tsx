"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

export default function ShippingPolicyPage() {
  const [trackInput, setTrackInput] = useState("");
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackingResult, setTrackingResult] = useState<any>(null);
  const [trackingError, setTrackingError] = useState("");

  const handleTrackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackInput.trim()) return;

    setTrackingLoading(true);
    setTrackingError("");
    setTrackingResult(null);

    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: trackInput.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setTrackingResult(data.data);
      } else {
        setTrackingError(data.error || "Order not found. Please verify your tracking number.");
      }
    } catch {
      setTrackingError("Failed to fetch tracking data. Please try again.");
    } finally {
      setTrackingLoading(false);
    }
  };

  return (
    <div className="w-full pt-28 sm:pt-32 pb-24 text-black min-h-screen">
      <Container size="wide">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs font-mono text-neutral-500 mb-8 uppercase tracking-wider">
          <Link href="/" className="hover:text-black transition-colors">
            Home
          </Link>
          <span>/</span>
          <Link href="/store" className="hover:text-black transition-colors">
            Store
          </Link>
          <span>/</span>
          <span className="text-black font-bold">Shipping Policy</span>
        </div>

        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-semibold text-neutral-700 mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-black animate-pulse" />
            <span>Fulfilment &amp; Delivery</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-black font-sans leading-tight">
            Shipping Policy
          </h1>
          <p className="text-sm sm:text-base text-neutral-700 mt-4 leading-relaxed font-sans font-medium">
            We offer both prepaid and Cash on Delivery (COD) payment options for eligible orders. COD availability may depend on your delivery location and order details.
          </p>
        </div>

        {/* Live Tracking Interactive Box */}
        <div className="bg-white/85 backdrop-blur-md rounded-2xl p-6 sm:p-8 border border-black/15 shadow-[0_4px_25px_rgba(0,0,0,0.06)] mb-16 max-w-3xl">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-black text-black">Track Your Shipment Live</h2>
              <p className="text-xs text-neutral-600">
                Enter your LIGHTINMOTION Order ID (e.g. LIM-94821) or Courier AWB number.
              </p>
            </div>
          </div>

          <form onSubmit={handleTrackSubmit} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={trackInput}
              onChange={(e) => setTrackInput(e.target.value)}
              placeholder="e.g. LIM-94821 or 1482049102"
              className="flex-1 bg-[#ECEAE4]/70 border border-black/20 rounded-xl px-4 py-3 text-sm text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
            />
            <button
              type="submit"
              disabled={trackingLoading}
              className="px-6 py-3 bg-black hover:bg-neutral-800 text-white rounded-xl text-sm font-bold transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {trackingLoading ? "Locating..." : "Track Order"}
            </button>
          </form>

          {trackingError && (
            <p className="text-xs text-red-600 font-bold mt-3 animate-in fade-in">{trackingError}</p>
          )}

          {trackingResult && (
            <div className="mt-6 pt-6 border-t border-black/10 space-y-4 animate-in fade-in">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-neutral-500 uppercase">Status</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                    <span className="font-extrabold text-sm sm:text-base text-black">
                      {trackingResult.status}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-neutral-500 uppercase">Carrier</span>
                  <p className="font-bold text-sm text-black">{trackingResult.carrier}</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-neutral-500 uppercase">ETA</span>
                  <p className="font-bold text-sm text-emerald-800">
                    {trackingResult.estimatedDelivery}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-3">
                {trackingResult.steps.map((st: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="flex items-center gap-2">
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          st.done ? "bg-black text-white" : "bg-neutral-200 text-neutral-400"
                        }`}
                      >
                        {st.done ? "✓" : "○"}
                      </span>
                      <span className={st.done ? "text-black font-semibold" : "text-neutral-400"}>
                        {st.title}
                      </span>
                    </span>
                    <span className="text-neutral-500 font-mono text-xs">{st.time}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Policy Details Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl">
          {/* 01: Order Confirmation */}
          <div className="bg-white/70 p-6 sm:p-7 rounded-2xl border border-black/10 shadow-xs space-y-3">
            <div className="w-8 h-8 rounded-lg bg-black/5 flex items-center justify-center text-black font-mono font-bold text-sm">
              01
            </div>
            <h2 className="text-lg font-black text-black">Order Confirmation</h2>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Every order must be confirmed with you by WhatsApp or phone call before it is shipped. Please provide accurate contact details and respond to our confirmation message or call. We’ll ship your order only after confirmation.
            </p>
          </div>

          {/* 02: Delivery Options */}
          <div className="bg-white/70 p-6 sm:p-7 rounded-2xl border border-black/10 shadow-xs space-y-3">
            <div className="w-8 h-8 rounded-lg bg-black/5 flex items-center justify-center text-black font-mono font-bold text-sm">
              02
            </div>
            <h2 className="text-lg font-black text-black">Delivery Options</h2>
            <div className="text-xs sm:text-sm text-neutral-700 space-y-2.5 leading-relaxed">
              <p>
                <strong className="text-black">Standard Delivery:</strong> Usually takes 7–8 days from dispatch.
              </p>
              <p>
                <strong className="text-black">Fast Delivery:</strong> Usually takes 4–5 days from dispatch and is available for an additional charge. Availability and the extra fee will be confirmed before dispatch.
              </p>
              <p className="text-xs text-neutral-600 pt-1">
                Delivery timelines are estimates and may vary depending on your location, courier availability, weather, public holidays, or other circumstances.
              </p>
            </div>
          </div>

          {/* 03: Order Processing and Tracking */}
          <div className="bg-white/70 p-6 sm:p-7 rounded-2xl border border-black/10 shadow-xs space-y-3">
            <div className="w-8 h-8 rounded-lg bg-black/5 flex items-center justify-center text-black font-mono font-bold text-sm">
              03
            </div>
            <h2 className="text-lg font-black text-black">Order Processing and Tracking</h2>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Orders are processed after payment is confirmed, where applicable, and after you confirm the order by WhatsApp or phone call. Once your order is dispatched, we’ll share tracking details. Tracking updates may take some time to appear.
            </p>
          </div>

          {/* 04: Delivery Details */}
          <div className="bg-white/70 p-6 sm:p-7 rounded-2xl border border-black/10 shadow-xs space-y-3">
            <div className="w-8 h-8 rounded-lg bg-black/5 flex items-center justify-center text-black font-mono font-bold text-sm">
              04
            </div>
            <h2 className="text-lg font-black text-black">Delivery Details</h2>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              Please make sure your shipping address and phone number are complete and correct. Incorrect or incomplete details may delay delivery.
            </p>
          </div>

          {/* 05: Delays, Damage, or Missing Orders */}
          <div className="md:col-span-2 bg-white/70 p-6 sm:p-7 rounded-2xl border border-black/10 shadow-xs space-y-3">
            <div className="w-8 h-8 rounded-lg bg-black/5 flex items-center justify-center text-black font-mono font-bold text-sm">
              05
            </div>
            <h2 className="text-lg font-black text-black">Delays, Damage, or Missing Orders</h2>
            <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
              If your order is delayed, arrives damaged, or tracking shows it was delivered but you haven’t received it, contact us with your order number. For damaged packages, please include photos so we can investigate.
            </p>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              Delivery dates are estimates and are not guaranteed. We’ll do our best to help resolve shipping issues as quickly as possible.
            </p>
          </div>
        </div>

        {/* Need Help CTA */}
        <div className="mt-16 p-8 rounded-2xl bg-neutral-900 text-white flex flex-col md:flex-row items-center justify-between gap-6 max-w-5xl">
          <div>
            <h2 className="text-xl font-black">Need help with an order or fast delivery?</h2>
            <p className="text-xs text-neutral-400 mt-1">
              Contact our fulfilment desk with your order number for assistance.
            </p>
          </div>
          <Link
            href="/reseller"
            className="px-6 py-3 bg-white text-black font-bold rounded-xl text-sm hover:bg-neutral-200 transition-colors shrink-0"
          >
            Contact Fulfilment Desk
          </Link>
        </div>
      </Container>
    </div>
  );
}
