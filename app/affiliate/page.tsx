"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

export default function AffiliatePage() {
  const formSectionRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    instagramHandle: "",
    averageReach: "5k - 15k",
    phone: "",
    contentSummary: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scrollToForm = () => {
    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(() => nameInputRef.current?.focus(), 450);
  };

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
          type: "creator-hunt",
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          company: `Instagram (${formData.instagramHandle})`,
          message: `[AVG REEL REACH: ${formData.averageReach}] ${formData.contentSummary}`,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setResultMessage(data.message);
        setTicketId(data.ticketId);
        setFormData({
          name: "",
          email: "",
          instagramHandle: "",
          averageReach: "5k - 15k",
          phone: "",
          contentSummary: "",
        });
      } else {
        setError(data.error || "Failed to submit application.");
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
          <span className="text-black font-bold">Creator Hunt</span>
        </div>

        {/* Hero Section */}
        <div className="max-w-3xl mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/5 border border-black/10 text-xs font-semibold text-neutral-700 mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
            <span>Instagram Creator Hunt</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-black font-sans leading-tight">
            LIGHTINMOTION Creator Hunt
          </h1>
          <p className="text-sm sm:text-base text-neutral-700 mt-4 leading-relaxed font-sans font-medium">
            Create a reel featuring LIGHTINMOTION and get up to 50% off your purchase. Your offer is based on your Instagram reach.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={scrollToForm}
              className="px-6 py-3 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs sm:text-sm font-extrabold transition-all shadow-md active:scale-95 cursor-pointer"
            >
              Apply to Join
            </button>
          </div>
        </div>

        {/* Benefit Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16 max-w-5xl">
          <div className="bg-white/80 p-6 rounded-2xl border border-black/10 shadow-xs space-y-2.5">
            <span className="text-2xl">🏷️</span>
            <h3 className="text-base font-extrabold text-black">Up to 50% Off</h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Get a creator discount based on your Instagram reach.
            </p>
          </div>
          <div className="bg-white/80 p-6 rounded-2xl border border-black/10 shadow-xs space-y-2.5">
            <span className="text-2xl">🎬</span>
            <h3 className="text-base font-extrabold text-black">Create a Reel</h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Share a reel featuring your LIGHTINMOTION setup or product experience.
            </p>
          </div>
          <div className="bg-white/80 p-6 rounded-2xl border border-black/10 shadow-xs space-y-2.5">
            <span className="text-2xl">🤝</span>
            <h3 className="text-base font-extrabold text-black">A Chance to Collaborate</h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              We’ll review your profile and reach, then contact selected creators with the next steps.
            </p>
          </div>
        </div>

        {/* Who We're Looking For + Application Form */}
        <div
          id="creator-hunt-form"
          ref={formSectionRef}
          className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start max-w-6xl scroll-mt-28"
        >
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white/80 p-6 sm:p-8 rounded-2xl border border-black/10 shadow-xs space-y-4">
              <h2 className="text-xl font-black text-black">Who We’re Looking For</h2>
              <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed">
                We’re looking for Instagram creators who make engaging content about:
              </p>
              <ul className="text-xs sm:text-sm text-neutral-700 space-y-2.5 list-none">
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-700 font-bold">✓</span>
                  <span>Desk setups, gaming rooms, and battlestations</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-700 font-bold">✓</span>
                  <span>Gaming, streaming, and creator spaces</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-emerald-700 font-bold">✓</span>
                  <span>Home theatre, lighting, and room makeovers</span>
                </li>
              </ul>
              <p className="text-xs text-neutral-600 pt-2 border-t border-black/10 leading-relaxed">
                You don’t need a huge following to apply. We consider your reach and the fit of your content.
              </p>
            </div>
          </div>

          {/* Application Form */}
          <div className="lg:col-span-6 bg-white/90 backdrop-blur-md p-6 sm:p-8 rounded-2xl border border-black/15 shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
            <h2 className="text-xl font-black text-black mb-1">Apply for the Creator Hunt</h2>
            <p className="text-xs text-neutral-600 mb-6">
              Tell us about your Instagram account. We’ll review your reach and get back to you if there’s a fit.
            </p>

            {ticketId ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-center space-y-3 animate-in fade-in">
                <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto text-lg font-bold">
                  ✓
                </div>
                <h3 className="text-base font-black text-emerald-950">
                  Application Received: {ticketId}
                </h3>
                <p className="text-xs text-emerald-800 leading-relaxed">{resultMessage}</p>
                <button
                  type="button"
                  onClick={() => setTicketId(null)}
                  className="px-4 py-2 bg-black text-white text-xs font-bold rounded-xl cursor-pointer hover:bg-neutral-800"
                >
                  Submit Another
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Full Name
                    </label>
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Aryan Sharma"
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="creator@instagram.com"
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Instagram Handle / Profile Link
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.instagramHandle}
                      onChange={(e) =>
                        setFormData({ ...formData, instagramHandle: e.target.value })
                      }
                      placeholder="@yourhandle or instagram.com/..."
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3.5 py-2.5 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                      Average Reel Reach
                    </label>
                    <select
                      value={formData.averageReach}
                      onChange={(e) =>
                        setFormData({ ...formData, averageReach: e.target.value })
                      }
                      className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl px-3 py-2.5 text-xs text-black outline-none focus:border-black/50"
                    >
                      <option value="Under 5k">Under 5k</option>
                      <option value="5k - 15k">5k - 15k</option>
                      <option value="15k - 50k">15k - 50k</option>
                      <option value="50k - 150k">50k - 150k</option>
                      <option value="150k+">150k+</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                    Phone / WhatsApp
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

                <div>
                  <label className="block text-xs font-mono uppercase text-neutral-600 mb-1">
                    Tell us about your content
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={formData.contentSummary}
                    onChange={(e) =>
                      setFormData({ ...formData, contentSummary: e.target.value })
                    }
                    placeholder="Share details about your setup, niche, and the kind of reel you want to create..."
                    className="w-full bg-[#ECEAE4]/60 border border-black/15 rounded-xl p-3 text-xs text-black placeholder:text-neutral-500 outline-none focus:border-black/50 resize-none"
                  />
                </div>

                {error && <p className="text-xs text-red-600 font-bold">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-extrabold transition-all shadow-md active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Submitting Application..." : "Apply Now"}
                </button>

                <p className="text-[11px] text-neutral-500 leading-relaxed pt-1">
                  The discount offered depends on your Instagram reach and is confirmed after your application is reviewed. Selected creators are expected to publish a reel featuring LIGHTINMOTION according to the collaboration details shared with them.
                </p>
              </form>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}
