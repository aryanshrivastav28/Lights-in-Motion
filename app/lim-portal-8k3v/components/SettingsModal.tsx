"use client";

import React, { useEffect, useState } from "react";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type SettingSection =
  | "general"
  | "payments"
  | "shipping"
  | "domains"
  | "policies"
  | "apps"
  | "notifications"
  | "users";

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [activeSection, setActiveSection] = useState<SettingSection>("general");
  const [searchQuery, setSearchQuery] = useState("");
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    resendConfigured?: boolean;
    smtpConfigured?: boolean;
    fromAddress?: string;
    adminEmail?: string;
  } | null>(null);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/email/test", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.success) {
          setEmailStatus(data);
          setTestEmailTo((prev) => prev || data.adminEmail || "");
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const handleSendTestEmail = async () => {
    setIsSendingTest(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/email/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: testEmailTo.trim() }),
      });
      const data = await res.json();
      if (data?.delivered) {
        setTestResult({
          ok: true,
          message: `✓ Delivered to ${data.to} via ${String(data.provider).toUpperCase()}${
            data.fallbackUsed ? " (SMTP fallback used while Resend DNS finishes verifying)" : ""
          }`,
        });
      } else {
        setTestResult({
          ok: false,
          message: `✕ Not delivered: ${data?.error || "Check Vercel env vars and Resend DNS verification."}`,
        });
      }
    } catch {
      setTestResult({ ok: false, message: "✕ Network error sending test email." });
    } finally {
      setIsSendingTest(false);
    }
  };

  if (!isOpen) return null;

  const menuItems: { id: SettingSection; label: string; icon: string }[] = [
    { id: "general", label: "General", icon: "🏪" },
    { id: "payments", label: "Payments", icon: "💳" },
    { id: "shipping", label: "Shipping and delivery", icon: "🚚" },
    { id: "domains", label: "Domains", icon: "🌐" },
    { id: "apps", label: "Apps and sales channels", icon: "📦" },
    { id: "policies", label: "Policies", icon: "📜" },
    { id: "notifications", label: "Notifications", icon: "🔔" },
    { id: "users", label: "Users and permissions", icon: "👥" },
  ];

  const filteredMenuItems = menuItems.filter((item) =>
    item.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-[#121212] w-full max-w-5xl h-[88vh] rounded-2xl border border-neutral-800 shadow-2xl flex overflow-hidden text-neutral-200 font-sans">
        
        {/* Left Sidebar matching Screenshot 1 */}
        <aside className="w-80 bg-[#1a1a1a] border-r border-neutral-800 flex flex-col p-4 shrink-0">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-2 text-xs font-bold text-neutral-300 hover:text-white transition-colors cursor-pointer"
            >
              <span>← Settings</span>
            </button>
            <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-bold px-2 py-0.5 rounded-md border border-emerald-500/30">
              Active Store
            </span>
          </div>

          {/* Search Settings */}
          <div className="my-3">
            <input
              type="text"
              placeholder="Search settings..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#262626] border border-neutral-700 rounded-lg px-3 py-1.5 text-xs text-white placeholder-neutral-500 outline-none focus:border-neutral-400"
            />
          </div>

          {/* Store Info Banner */}
          <div className="p-3 bg-[#222222] rounded-xl border border-neutral-800 mb-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-black border border-neutral-700 flex items-center justify-center font-bold text-white text-xs">
              LIM
            </div>
            <div className="truncate">
              <span className="text-xs font-bold text-white block truncate">LIGHTINMOTION</span>
              <span className="text-[10px] text-neutral-400 font-mono truncate block">lightinmotionofficial.com</span>
            </div>
          </div>

          {/* Menu Items List */}
          <nav className="flex-1 overflow-y-auto space-y-1 text-xs">
            {filteredMenuItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg transition-colors cursor-pointer text-left ${
                  activeSection === item.id
                    ? "bg-[#333333] text-white font-bold"
                    : "text-neutral-400 hover:bg-[#262626] hover:text-white"
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Right Content Canvas */}
        <div className="flex-1 bg-[#141414] p-6 sm:p-8 overflow-y-auto space-y-6">
          
          {/* General Section */}
          {activeSection === "general" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">General Information</h2>
                <p className="text-xs text-neutral-400">View and manage your official business details and store profile</p>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-4">
                <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Store Profile</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-neutral-400 mb-1">Store Name</label>
                    <input
                      type="text"
                      readOnly
                      value="LIGHTINMOTION"
                      className="w-full bg-[#282828] border border-neutral-700 rounded-lg px-3 py-2 text-white font-medium outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-400 mb-1">Primary Email</label>
                    <input
                      type="text"
                      readOnly
                      value="abhaykushwaha2549@gmail.com"
                      className="w-full bg-[#282828] border border-neutral-700 rounded-lg px-3 py-2 text-white font-medium outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-400 mb-1">Store Currency</label>
                    <input
                      type="text"
                      readOnly
                      value="Indian Rupee (INR ₹)"
                      className="w-full bg-[#282828] border border-neutral-700 rounded-lg px-3 py-2 text-white font-medium outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-neutral-400 mb-1">Timezone</label>
                    <input
                      type="text"
                      readOnly
                      value="Asia/Kolkata (IST +5:30)"
                      className="w-full bg-[#282828] border border-neutral-700 rounded-lg px-3 py-2 text-white font-medium outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Payments Section */}
          {activeSection === "payments" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">Payment Providers</h2>
                <p className="text-xs text-neutral-400">Accept payments via UPI, Debit/Credit Cards, NetBanking, and COD</p>
              </div>

              {/* Razorpay Gateway Card */}
              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#0c2340] border border-[#1b3d68] flex items-center justify-center font-black text-cyan-400 text-sm">
                      RZP
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Razorpay Secure Checkout</h3>
                      <p className="text-xs text-neutral-400">UPI (Google Pay, PhonePe, Paytm), Visa/Mastercard, NetBanking</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    ✓ Connected
                  </span>
                </div>

                <div className="pt-3 border-t border-neutral-800 grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-neutral-500 block">Gateway Key Status</span>
                    <span className="text-neutral-200 font-mono font-semibold">Live Production Keys Active</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Settlement Schedule</span>
                    <span className="text-neutral-200 font-semibold">T+2 Days Direct Bank Deposit</span>
                  </div>
                </div>
              </div>

              {/* Cash on Delivery Card */}
              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Cash on Delivery (COD)</h3>
                  <p className="text-xs text-neutral-400">Allow customers to pay cash when their order arrives</p>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-neutral-800 text-neutral-300 border border-neutral-700">
                  Active
                </span>
              </div>
            </div>
          )}

          {/* Shipping Section */}
          {activeSection === "shipping" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">Shipping and Delivery</h2>
                <p className="text-xs text-neutral-400">Configure logistics, courier routing, and dispatch automation</p>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#3b1263] border border-[#5d2594] flex items-center justify-center font-black text-purple-300 text-sm">
                      SR
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">Shiprocket Direct API Sync</h3>
                      <p className="text-xs text-neutral-400">Connected account: freefireeeerrr123@gmail.com</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    ✓ Active Sync
                  </span>
                </div>

                <div className="pt-3 border-t border-neutral-800 text-xs text-neutral-400 space-y-2">
                  <p>• Automated AWB generation & courier selection (BlueDart, Delhivery, Ekart, DTDC)</p>
                  <p>• Auto-sync live customer orders &amp; shipping status directly between Admin &amp; Shiprocket</p>
                  <div className="mt-2 p-3 rounded-lg bg-[#161616] border border-neutral-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-neutral-500 block font-bold">
                        Shiprocket Real-Time Webhook URL
                      </span>
                      <span className="font-mono text-neutral-200 text-[11px]">
                        https://lightinmotionofficial.com/api/shiprocket/webhook
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard
                          ?.writeText("https://lightinmotionofficial.com/api/shiprocket/webhook")
                          .catch(() => {});
                      }}
                      className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 font-semibold text-[11px] cursor-pointer"
                    >
                      Copy URL
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Domains Section */}
          {activeSection === "domains" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">Domains</h2>
                <p className="text-xs text-neutral-400">Manage custom domains and SSL security certificates</p>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">lightinmotionofficial.com</h3>
                  <span className="text-xs text-neutral-400 font-mono">Primary domain • SSL Secured</span>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Connected
                </span>
              </div>
            </div>
          )}

          {/* Notifications & Email Automation Section */}
          {activeSection === "notifications" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">Notifications &amp; Automated Emails</h2>
                <p className="text-xs text-neutral-400">
                  Live status of order confirmations, branded invoices, dispatch alerts, and test delivery
                </p>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-white">Email Delivery Engine</h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Primary: {emailStatus?.resendConfigured ? "Resend API" : emailStatus?.smtpConfigured ? "Gmail SMTP" : "Not configured"}
                      {emailStatus?.resendConfigured && emailStatus?.smtpConfigured ? " (with automatic SMTP fallback)" : ""}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      emailStatus?.configured
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : "bg-amber-500/15 text-amber-400 border-amber-500/30"
                    }`}
                  >
                    {emailStatus?.configured
                      ? `✓ Active (${String(emailStatus.provider).toUpperCase()})`
                      : "Pending Setup"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-neutral-800">
                  <div>
                    <span className="text-neutral-500 block">From Header</span>
                    <span className="text-neutral-200 font-mono">{emailStatus?.fromAddress || "LIGHTINMOTION <orders@lightinmotionofficial.com>"}</span>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Admin Notification Email</span>
                    <span className="text-neutral-200 font-mono">{emailStatus?.adminEmail || "lightinmotion34@gmail.com"}</span>
                  </div>
                </div>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-3 text-xs">
                <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Automated Email Triggers</h3>
                <ul className="space-y-2 text-neutral-300">
                  <li>✓ <strong>Order Placed (Razorpay / COD):</strong> Sends HTML confirmation + official invoice to customer &amp; admin alert.</li>
                  <li>✓ <strong>Manual &quot;Send invoice&quot; Button:</strong> Emails updated order invoice directly from Order Detail screen &amp; logs in Timeline.</li>
                  <li>✓ <strong>Dispatch / Tracking Update &amp; Shiprocket Sync:</strong> Automatically emails AWB tracking details when fulfilled / in transit / delivered.</li>
                  <li>✓ <strong>Support / Warranty / Return Tickets:</strong> Sends confirmation &amp; admin alert on every inquiry submission.</li>
                </ul>
              </div>

              <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-5 space-y-3 text-xs">
                <h3 className="text-xs font-bold text-neutral-300 uppercase tracking-wider">Send Live Verification Test Email</h3>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Enter recipient email..."
                    className="flex-1 min-w-[220px] bg-[#282828] border border-neutral-700 rounded-lg px-3 py-2 text-white outline-none focus:border-neutral-400"
                  />
                  <button
                    type="button"
                    disabled={isSendingTest}
                    onClick={handleSendTestEmail}
                    className="px-4 py-2 rounded-lg bg-white text-black font-bold hover:bg-neutral-200 cursor-pointer disabled:opacity-50"
                  >
                    {isSendingTest ? "Sending..." : "Send Test Email"}
                  </button>
                </div>
                {testResult && (
                  <p className={`text-xs font-semibold ${testResult.ok ? "text-emerald-400" : "text-amber-400"}`}>
                    {testResult.message}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Policies Section */}
          {activeSection === "policies" && (
            <div className="space-y-6 animate-in fade-in duration-150">
              <div className="border-b border-neutral-800 pb-4">
                <h2 className="text-lg font-bold text-white">Legal &amp; Store Policies</h2>
                <p className="text-xs text-neutral-400">Customer policies linked at storefront checkout</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-4">
                  <h4 className="text-xs font-bold text-white mb-1">Return &amp; Refund Policy</h4>
                  <p className="text-[11px] text-neutral-400">7-Day replacement warranty on optical hardware defects.</p>
                </div>
                <div className="bg-[#1f1f1f] rounded-xl border border-neutral-800 p-4">
                  <h4 className="text-xs font-bold text-white mb-1">Shipping Policy</h4>
                  <p className="text-[11px] text-neutral-400">Free standard express courier across all pincodes in India.</p>
                </div>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};
export default SettingsModal;
