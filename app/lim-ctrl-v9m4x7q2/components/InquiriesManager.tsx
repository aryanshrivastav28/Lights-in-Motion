"use client";

import React, { useState, useEffect, useCallback } from "react";
import type { InquiryStatus, StoredInquiry } from "@/lib/data/inquiries-store";

interface EmailStatus {
  configured: boolean;
  provider: "smtp" | "resend" | "none";
  adminEmail: string;
}

const TYPE_LABELS: Record<string, string> = {
  reseller: "Wholesale & Reseller",
  affiliate: "Creator Hunt",
  returns: "Return / Exchange",
  warranty: "Warranty Claim",
  general: "Support / Query",
};

const STATUS_STYLES: Record<InquiryStatus, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  in_progress: "bg-blue-100 text-blue-800 border-blue-200",
  resolved: "bg-emerald-100 text-emerald-800 border-emerald-200",
  closed: "bg-neutral-200 text-neutral-700 border-neutral-300",
};

export const InquiriesManager: React.FC<{
  onPendingCountChange?: (count: number) => void;
}> = ({ onPendingCountChange }) => {
  const [inquiries, setInquiries] = useState<StoredInquiry[]>([]);
  const [emailStatus, setEmailStatus] = useState<EmailStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedInquiry, setSelectedInquiry] = useState<StoredInquiry | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadInquiries = useCallback(async () => {
    try {
      const res = await fetch("/api/contact", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.inquiries)) {
        setInquiries(data.inquiries);
        setEmailStatus(data.emailStatus || null);
        const pendingCount = data.inquiries.filter(
          (i: StoredInquiry) => (i.status || "pending") === "pending"
        ).length;
        onPendingCountChange?.(pendingCount);
      }
    } catch {
      // ignore load failure
    } finally {
      setLoading(false);
    }
  }, [onPendingCountChange]);

  useEffect(() => {
    loadInquiries();
  }, [loadInquiries]);

  const handleUpdate = async (
    ticketId: string,
    updates: { status?: InquiryStatus; adminNote?: string }
  ) => {
    setSavingId(ticketId);
    try {
      const res = await fetch("/api/contact", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticketId, ...updates }),
      });
      const json = await res.json();
      if (json?.success && json.inquiry) {
        setInquiries((prev) => {
          const next = prev.map((it) => (it.ticketId === ticketId ? json.inquiry : it));
          onPendingCountChange?.(next.filter((i) => i.status === "pending").length);
          return next;
        });
        if (selectedInquiry?.ticketId === ticketId) {
          setSelectedInquiry(json.inquiry);
        }
      }
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (ticketId: string) => {
    const res = await fetch(`/api/contact?ticketId=${encodeURIComponent(ticketId)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (json?.success) {
      setInquiries((prev) => {
        const next = prev.filter((it) => it.ticketId !== ticketId);
        onPendingCountChange?.(next.filter((i) => i.status === "pending").length);
        return next;
      });
      if (selectedInquiry?.ticketId === ticketId) {
        setSelectedInquiry(null);
      }
    }
  };

  const filtered = inquiries.filter((item) => {
    const matchType = typeFilter === "all" || item.type === typeFilter;
    const matchStatus = statusFilter === "all" || item.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchSearch =
      !q ||
      item.ticketId.toLowerCase().includes(q) ||
      (item.name || "").toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q) ||
      (item.company || "").toLowerCase().includes(q) ||
      (item.phone || "").toLowerCase().includes(q) ||
      item.message.toLowerCase().includes(q);
    return matchType && matchStatus && matchSearch;
  });

  return (
    <div className="p-5 sm:p-8 max-w-[1440px] mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#202223]">
            Inquiries &amp; Customer Requests
          </h1>
          <p className="text-xs text-[#616161]">
            Wholesale &amp; Reseller inquiries, Creator Hunt applications, Return/Exchange &amp; Warranty claims appear here in real time.
          </p>
        </div>
        <button
          type="button"
          onClick={loadInquiries}
          className="px-3.5 py-2 rounded-lg bg-white border border-[#d4d4d4] text-xs font-semibold text-[#202223] hover:bg-neutral-50 cursor-pointer self-start sm:self-auto"
        >
          ↻ Refresh Requests
        </button>
      </div>

      {/* Email Automation Status Banner */}
      {emailStatus && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            emailStatus.configured
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-200 text-amber-900"
          }`}
        >
          <div>
            {emailStatus.configured ? (
              <span>
                <strong>Email Automation Active ({emailStatus.provider.toUpperCase()}):</strong>{" "}
                New inquiries alert <strong>{emailStatus.adminEmail}</strong> and orders automatically email customer PDF-style HTML invoices.
              </span>
            ) : (
              <span>
                <strong>Action needed for Email Delivery:</strong> Requests still appear here cleanly, and invoice/alert email delivery is coded &amp; ready. Add <code className="bg-amber-100 px-1 rounded">SMTP_USER</code> + <code className="bg-amber-100 px-1 rounded">SMTP_PASS</code> (Gmail App Password) OR <code className="bg-amber-100 px-1 rounded">RESEND_API_KEY</code> in Vercel Environment Variables to send live emails to <strong>{emailStatus.adminEmail}</strong> &amp; customers.
              </span>
            )}
          </div>
        </div>
      )}

      {/* Filters Bar */}
      <div className="bg-white rounded-xl border border-[#e3e3e3] p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between shadow-2xs">
        <div className="flex flex-wrap gap-2">
          {["all", "reseller", "affiliate", "returns", "warranty", "general"].map((tp) => (
            <button
              key={tp}
              type="button"
              onClick={() => setTypeFilter(tp)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                typeFilter === tp
                  ? "bg-[#202223] text-white border-[#202223]"
                  : "bg-[#f6f6f7] text-[#303030] border-[#e3e3e3] hover:bg-[#ebebeb]"
              }`}
            >
              {tp === "all" ? "All Sources" : TYPE_LABELS[tp]}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#d4d4d4] rounded-lg bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, ticket, phone..."
            className="px-3 py-1.5 text-xs border border-[#d4d4d4] rounded-lg bg-white min-w-[210px]"
          />
        </div>
      </div>

      {/* Main List + Detail Drawer Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div
          className={`${
            selectedInquiry ? "lg:col-span-7" : "lg:col-span-12"
          } bg-white rounded-xl border border-[#e3e3e3] shadow-2xs overflow-hidden`}
        >
          {loading ? (
            <div className="p-10 text-center text-xs text-neutral-500">
              Loading customer inquiries...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#202223]">No inquiries match filter</p>
              <p className="text-xs text-[#616161]">
                Any submissions from Wholesale/Reseller, Creator Hunt, Returns, or Warranty forms appear here immediately.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-neutral-700">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-semibold uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Ticket / Source</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filtered.map((item) => (
                    <tr
                      key={item.ticketId}
                      onClick={() => {
                        setSelectedInquiry(item);
                        setNoteDraft(item.adminNote || "");
                      }}
                      className={`cursor-pointer transition-colors ${
                        selectedInquiry?.ticketId === item.ticketId
                          ? "bg-blue-50/70"
                          : "hover:bg-neutral-50"
                      }`}
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono font-bold text-[#202223]">{item.ticketId}</div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-neutral-100 text-[10px] font-semibold text-neutral-700">
                          {TYPE_LABELS[item.type] || item.type}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="font-bold text-[#202223]">{item.name || "—"}</div>
                        <div className="text-neutral-600">{item.email}</div>
                        {item.phone && <div className="text-neutral-500">{item.phone}</div>}
                      </td>
                      <td className="py-3 px-4 align-top max-w-xs">
                        {item.company && (
                          <div className="text-[11px] font-semibold text-neutral-800 truncate">
                            {item.company}
                          </div>
                        )}
                        {item.orderId && (
                          <div className="text-[11px] font-mono text-blue-700">
                            Order: {item.orderId}
                          </div>
                        )}
                        <div className="text-neutral-600 line-clamp-2 mt-0.5">{item.message}</div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            STATUS_STYLES[item.status] || STATUS_STYLES.pending
                          }`}
                        >
                          {item.status.replace("_", " ")}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top text-right text-[11px] text-neutral-500 whitespace-nowrap">
                        {new Date(item.receivedAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected Inquiry Action Panel */}
        {selectedInquiry && (
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#e3e3e3] p-5 shadow-2xs space-y-4 h-fit">
            <div className="flex items-start justify-between gap-2 border-b border-[#ececec] pb-3">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                  {TYPE_LABELS[selectedInquiry.type] || selectedInquiry.type}
                </span>
                <h3 className="text-base font-bold text-[#202223]">
                  {selectedInquiry.ticketId} — {selectedInquiry.name || selectedInquiry.email}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInquiry(null)}
                className="text-xs text-neutral-500 hover:text-black cursor-pointer"
              >
                ✕ Close
              </button>
            </div>

            <div className="space-y-1.5 text-xs text-neutral-700 bg-[#f9fafb] p-3.5 rounded-lg border border-[#ececec]">
              <div>
                <strong>Email:</strong> {selectedInquiry.email}
              </div>
              {selectedInquiry.phone && (
                <div>
                  <strong>Phone / WhatsApp:</strong> {selectedInquiry.phone}
                </div>
              )}
              {selectedInquiry.company && (
                <div>
                  <strong>Company / Social Handle:</strong> {selectedInquiry.company}
                </div>
              )}
              {selectedInquiry.orderId && (
                <div>
                  <strong>Order ID:</strong> {selectedInquiry.orderId}
                </div>
              )}
              {selectedInquiry.variant && (
                <div>
                  <strong>Reason / Info:</strong> {selectedInquiry.variant}
                </div>
              )}
              <div>
                <strong>Received:</strong>{" "}
                {new Date(selectedInquiry.receivedAt).toLocaleString("en-IN")}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                Customer Request / Message
              </label>
              <div className="p-3.5 rounded-lg bg-white border border-[#e3e3e3] text-xs text-neutral-800 whitespace-pre-wrap leading-relaxed">
                {selectedInquiry.message}
              </div>
            </div>

            {/* Quick Reply Buttons */}
            <div className="flex flex-wrap gap-2">
              <a
                href={`mailto:${encodeURIComponent(
                  selectedInquiry.email
                )}?subject=${encodeURIComponent(
                  `Re: ${selectedInquiry.ticketId} — LIGHTINMOTION`
                )}`}
                className="px-3.5 py-2 rounded-lg bg-[#202223] text-white text-xs font-semibold hover:bg-black transition-colors"
              >
                ✉ Reply by Email
              </a>
              {selectedInquiry.phone && (
                <a
                  href={`https://wa.me/${selectedInquiry.phone.replace(/[^0-9]/g, "")}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                >
                  💬 Message on WhatsApp
                </a>
              )}
            </div>

            {/* Status & Admin Action Note */}
            <div className="space-y-3 pt-3 border-t border-[#ececec]">
              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Update Status
                </label>
                <select
                  value={selectedInquiry.status}
                  disabled={savingId === selectedInquiry.ticketId}
                  onChange={(e) =>
                    handleUpdate(selectedInquiry.ticketId, {
                      status: e.target.value as InquiryStatus,
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg bg-white"
                >
                  <option value="pending">Pending Review</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved / Approved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Internal Action Note
                </label>
                <textarea
                  rows={2}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Write quote sent, tracking/discount code shared, resolution notes..."
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => handleDelete(selectedInquiry.ticketId)}
                  className="text-xs text-red-600 hover:underline cursor-pointer"
                >
                  Delete Inquiry
                </button>
                <button
                  type="button"
                  disabled={savingId === selectedInquiry.ticketId}
                  onClick={() =>
                    handleUpdate(selectedInquiry.ticketId, { adminNote: noteDraft })
                  }
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingId === selectedInquiry.ticketId ? "Saving..." : "Save Action Note"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
