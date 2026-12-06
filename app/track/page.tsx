"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

export default function TrackOrderPage() {
  const router = useRouter();
  const [orderId, setOrderId] = useState("");
  const [contact, setContact] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSearching(true);
    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: orderId.trim(),
          contact: contact.trim(),
        }),
      });
      const data = await res.json();
      if (data?.success && data.redirectUrl) {
        router.push(data.redirectUrl);
      } else {
        setError(data?.error || "Could not find a matching order.");
      }
    } catch {
      setError("Network error checking order status. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="w-full pt-28 sm:pt-32 pb-24 min-h-[85vh] text-black">
      <Container size="narrow">
        <div className="max-w-md mx-auto bg-white/95 rounded-2xl border border-black/10 shadow-xl p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-500">
              Live Order Tracking
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
              Track your order
            </h1>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Enter your LIGHTINMOTION Order Number (e.g. <span className="font-mono font-semibold">1004</span> or <span className="font-mono font-semibold">LIM-ORD-...</span>) and the email or phone number used at checkout.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1">
                Order Number / ID
              </label>
              <input
                type="text"
                required
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="e.g. 1004 or LIM-ORD-482910"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 outline-none focus:border-black font-mono text-xs sm:text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 mb-1">
                Checkout Email or Phone
              </label>
              <input
                type="text"
                required
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="you@example.com or 10-digit phone"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 outline-none focus:border-black text-xs sm:text-sm"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSearching}
              className="w-full py-3 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {isSearching ? "Finding your order..." : "View Live Order Status"}
            </button>
          </form>

          <div className="pt-3 border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-500">
            <Link href="/store" className="hover:text-black font-medium">
              &larr; Back to Store
            </Link>
            <Link href="/setup-guide" className="hover:text-black font-medium">
              Setup Guide &rarr;
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}
