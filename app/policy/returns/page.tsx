"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

export default function ReturnsPolicyPage() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    orderId: "",
    reason: "Return & Refund (Within 7 Days)",
    message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResultMessage(null);

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "return",
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          orderId: formData.orderId,
          message: `[REASON: ${formData.reason}] ${formData.message}`,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setResultMessage(data.message);
        setTicketId(data.ticketId);
        setFormData({
          name: "",
          email: "",
          phone: "",
          orderId: "",
          reason: "Return & Refund (Within 7 Days)",
          message: "",
        });
      } else {
        setError(data.error || "Failed to submit return or exchange request.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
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
          <span className="text-black font-bold">Return, Refund &amp; Exchange Policy</span>
        </div>

        {/* Header */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-semibold text-neutral-700 mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
            <span>7-Day Return &amp; 6-Month Exchange Warranty</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-black font-sans leading-tight">
            Return, Refund &amp; Exchange Policy
          </h1>
          <p className="text-sm sm:text-base text-neutral-700 mt-4 leading-relaxed font-sans font-medium">
            You may request a return and refund within 7 days of receiving your order. To start a request, contact us with your order number and reason for the return. We’ll share the next steps once your request is reviewed.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start max-w-6xl">
          {/* Left Column: Policy Details */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white/80 p-6 sm:p-8 rounded-2xl border border-black/10 shadow-xs space-y-4">
              <h2 className="text-xl font-black text-black">1. 7-Day Return &amp; Refund</h2>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                You may request a return and refund within 7 days of receiving your order. To start a request, contact us with your order number and reason for the return. We’ll share the next steps once your request is reviewed.
              </p>
            </div>

            <div className="bg-white/80 p-6 sm:p-8 rounded-2xl border border-black/10 shadow-xs space-y-4">
              <h2 className="text-xl font-black text-black">2. 6-Month Exchange Warranty</h2>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                We also offer a 6-month exchange warranty for eligible product issues. The warranty period begins on the date you receive your order. Contact us with your order details and a description of the issue to request an exchange.
              </p>
            </div>

            <div className="bg-white/80 p-6 sm:p-8 rounded-2xl border border-black/10 shadow-xs space-y-4">
              <h2 className="text-xl font-black text-black">Important Conditions</h2>
              <ul className="text-xs sm:text-sm text-neutral-700 space-y-2.5 list-none">
                <li className="flex items-start gap-2">
                  <span className="text-black font-bold mt-0.5">•</span>
                  <span>Products with physical damage are not eligible for a return, refund, or warranty exchange.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-black font-bold mt-0.5">•</span>
                  <span>Please keep the product and its original packaging and accessories until your request is resolved.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-black font-bold mt-0.5">•</span>
                  <span>
                    Please record a video while unboxing your package. If you request a return, also record a video while packing the product for return. These videos may be requested to help us review your claim.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-black font-bold mt-0.5">•</span>
                  <span>Return and exchange requests must be approved by LIGHTINMOTION before you send an item back.</span>
                </li>
              </ul>
              <p className="text-xs sm:text-sm text-neutral-800 font-semibold pt-2 border-t border-black/10">
                Contact our support team with your order number to begin a return or exchange request.
              </p>
            </div>
          </div>

          {/* Right Column: Interactive Return / Exchange Form */}
          <div className="lg:col-span-5 bg-white/90 backdrop-blur-md p-6 sm:p-8 rounded-2xl border border-black/15 shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
            <h2 className="text-xl font-black text-black mb-1">Request Return or Exchange</h2>
            <p className="text-xs text-neutral-600 mb-6">
              Submit your order number and issue details to start your request.
            </p>

            {ticketId ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center space-y-3 animate-in fade-in">
                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto text-lg font-bold">
                  ✓
                </div>
                <h3 className="text-base font-black text-emerald-950">Ticket Logged: {ticketId}</h3>
                <p className="text-xs text-emerald-800 leading-relaxed">{resultMessage}</p>
                <button
                  type="button"
                  onClick={() => setTicketId(null)}
                  className="px-4 py-2 bg-black text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-neutral-800"
                >
                  Submit Another Request
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Rahul Sharma"
                    className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="your@email.com"
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Order Number
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.orderId}
                      onChange={(e) => setFormData({ ...formData, orderId: e.target.value })}
                      placeholder="e.g. LIM-48201"
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Request Type
                    </label>
                    <select
                      value={formData.reason}
                      onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3 py-2.5 text-xs text-black outline-none focus:border-black/50"
                    >
                      <option>Return &amp; Refund (Within 7 Days)</option>
                      <option>6-Month Warranty Exchange</option>
                      <option>Product Defect / Malfunction</option>
                      <option>Incorrect Size Delivered</option>
                      <option>Other / Not Listed</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                    Reason / Issue Details
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    placeholder="Provide your reason for return or describe the product issue..."
                    className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl p-3 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50 resize-none"
                  />
                </div>

                {error && <p className="text-xs text-red-600 font-bold">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-extrabold transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Submitting Request..." : "Submit Return / Exchange Request"}
                </button>
              </form>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
