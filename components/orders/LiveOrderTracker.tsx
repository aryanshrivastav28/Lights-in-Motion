"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Container } from "@/components/ui/Container";

export interface PublicOrderView {
  id: string;
  orderNumber: number;
  createdAt: string;
  cancelled: boolean;
  cancelledAt?: string;
  shiprocketOrderId?: number;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  delivery: {
    country: string;
    address: string;
    apartment?: string;
    city: string;
    state: string;
    pinCode: string;
  };
  payment: {
    method: "razorpay" | "cod";
    status: "Paid" | "Pending" | "Refunded";
    transactionId?: string;
  };
  fulfillment: {
    status: "Unfulfilled" | "Fulfilled" | "In Transit" | "Delivered" | "Cancelled";
    trackingNumber?: string;
    carrier?: string;
    fulfilledAt?: string;
  };
  deliveryStatus?: string;
  deliveryMethod?: string;
  shippingLabel?: string;
  items: Array<{
    id: string;
    title: string;
    variantName: string;
    sku?: string;
    price: number;
    image: string;
    quantity: number;
  }>;
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  total: number;
  paidAmount?: number;
}

const formatRs = (amount: number) =>
  `Rs. ${(Number(amount) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const LiveOrderTracker: React.FC<{
  orderId: string;
  accessKey?: string;
  initialOrder: PublicOrderView | null;
}> = ({ orderId, accessKey: initialKey, initialOrder }) => {
  const [order, setOrder] = useState<PublicOrderView | null>(initialOrder);
  const [accessKey, setAccessKey] = useState<string>(initialKey || "");
  const [contactInput, setContactInput] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  const handleRefresh = async (silent = false) => {
    if (!order || !accessKey) return;
    if (!silent) setIsRefreshing(true);
    try {
      const res = await fetch(
        `/api/track?id=${encodeURIComponent(order.id)}&key=${encodeURIComponent(accessKey)}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data?.success && data.order) {
        setOrder(data.order);
      }
    } catch {
      // ignore transient network glitches
    } finally {
      if (!silent) setIsRefreshing(false);
    }
  };

  useEffect(() => {
    if (!order || !accessKey) return;
    const timer = setInterval(() => {
      handleRefresh(true);
    }, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, accessKey]);

  const handleVerifyContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);
    setIsVerifying(true);
    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          contact: contactInput.trim(),
        }),
      });
      const data = await res.json();
      if (data?.success && data.order) {
        setOrder(data.order);
        if (data.key) {
          setAccessKey(data.key);
          if (typeof window !== "undefined") {
            const url = new URL(window.location.href);
            url.searchParams.set("key", data.key);
            window.history.replaceState({}, "", url.toString());
          }
        }
      } else {
        setVerifyError(
          data?.error || "Could not verify order. Please check your email or phone number."
        );
      }
    } catch {
      setVerifyError("Network error verifying order details.");
    } finally {
      setIsVerifying(false);
    }
  };

  // Compute live 4-step milestone index (0=Confirmed, 1=Processing, 2=Shipped, 3=Delivered)
  const stageInfo = useMemo(() => {
    if (!order) return { index: 0, label: "Confirmed" };
    if (order.cancelled || order.fulfillment.status === "Cancelled") {
      return { index: -1, label: "Cancelled" };
    }
    const f = order.fulfillment.status;
    const d = (order.deliveryStatus || "").toLowerCase();
    if (f === "Delivered" || d === "delivered") {
      return { index: 3, label: "Delivered" };
    }
    if (
      f === "In Transit" ||
      f === "Fulfilled" ||
      Boolean(order.fulfillment.trackingNumber) ||
      d.includes("transit") ||
      d.includes("tracking")
    ) {
      return { index: 2, label: f === "In Transit" ? "In Transit" : "Shipped" };
    }
    return { index: 1, label: "Processing" };
  }, [order]);

  if (!order) {
    return (
      <div className="w-full pt-28 sm:pt-32 pb-24 min-h-[85vh] text-black">
        <Container size="narrow">
          <div className="bg-white/95 rounded-2xl border border-black/10 shadow-xl p-6 sm:p-8 max-w-md mx-auto space-y-5">
            <div className="space-y-1">
              <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-500">
                LIGHTINMOTION Order Status
              </span>
              <h1 className="text-2xl font-extrabold text-black">Verify your order</h1>
              <p className="text-xs text-neutral-600 leading-relaxed">
                Enter the email address or phone number used at checkout to view live updates for{" "}
                <span className="font-mono font-bold">{orderId}</span>.
              </p>
            </div>

            <form onSubmit={handleVerifyContact} className="space-y-3">
              <input
                type="text"
                required
                value={contactInput}
                onChange={(e) => setContactInput(e.target.value)}
                placeholder="Email address or Phone number"
                className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 text-sm outline-none focus:border-black"
              />
              {verifyError && (
                <p className="text-xs text-red-600 font-medium">{verifyError}</p>
              )}
              <button
                type="submit"
                disabled={isVerifying}
                className="w-full py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? "Checking..." : "View Live Order Status"}
              </button>
            </form>

            <div className="pt-2 border-t border-neutral-200 text-center">
              <Link href="/track" className="text-xs text-blue-600 hover:underline font-medium">
                Search another order &rarr;
              </Link>
            </div>
          </div>
        </Container>
      </div>
    );
  }

  const paidToday =
    order.paidAmount !== undefined
      ? order.paidAmount
      : order.payment.status === "Paid"
        ? order.total
        : 0;
  const balanceDue = Math.max(0, order.total - paidToday);

  const steps = [
    {
      title: "Confirmed",
      subtitle: "Order placed",
    },
    {
      title: "Processing",
      subtitle: "Packing & QC check",
    },
    {
      title: "Shipped",
      subtitle: order.fulfillment.carrier ? order.fulfillment.carrier : "Courier dispatch",
    },
    {
      title: "Delivered",
      subtitle: "At your doorstep",
    },
  ];

  return (
    <div className="w-full pt-28 sm:pt-32 pb-20 min-h-screen text-black">
      <Container size="wide">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Header Row */}
          <div className="bg-white/95 rounded-2xl border border-black/10 shadow-sm p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-neutral-500">
                  Order #{order.orderNumber}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                    order.cancelled
                      ? "bg-red-100 text-red-700"
                      : stageInfo.index === 3
                        ? "bg-emerald-100 text-emerald-800"
                        : stageInfo.index === 2
                          ? "bg-sky-100 text-sky-800"
                          : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {stageInfo.label}
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-black mt-1">
                Thank you, {order.customer.firstName}!
              </h1>
              <p className="text-xs text-neutral-500 mt-0.5">
                Placed on{" "}
                {new Date(order.createdAt).toLocaleString("en-IN", {
                  dateStyle: "long",
                  timeStyle: "short",
                })}{" "}
                &bull; Order ID: <span className="font-mono">{order.id}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isRefreshing}
                onClick={() => handleRefresh(false)}
                className="px-4 py-2 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-black cursor-pointer disabled:opacity-50"
              >
                {isRefreshing ? "Refreshing..." : "↻ Refresh Live Status"}
              </button>
              <Link
                href="/store"
                className="px-4 py-2 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold"
              >
                Visit Store
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Left Main Column */}
            <div className="lg:col-span-2 space-y-6">
              {/* Live 4-Step Progress Tracker */}
              <div className="bg-white/95 rounded-2xl border border-black/10 shadow-sm p-5 sm:p-6 space-y-5">
                {order.cancelled ? (
                  <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 space-y-1">
                    <h2 className="text-sm font-bold">This order was cancelled</h2>
                    <p className="text-xs">
                      If you have any questions about a refund or placing a new order, reply to your confirmation email or contact support.
                    </p>
                  </div>
                ) : (
                  <>
                    <div>
                      <h2 className="text-base font-extrabold text-black">
                        {stageInfo.index === 3
                          ? "Your order has been delivered"
                          : stageInfo.index === 2
                            ? "Your order is on the way"
                            : "We are preparing your order"}
                      </h2>
                      <p className="text-xs text-neutral-600 mt-1">
                        {stageInfo.index === 3
                          ? "Your LIGHTINMOTION order was successfully delivered."
                          : stageInfo.index === 2
                            ? "Your shipment has been handed over to our courier partner. Track progress using the AWB number below."
                            : "Every LIGHTINMOTION unit undergoes hardware QC before dispatch. Standard delivery takes 7–8 days from dispatch."}
                      </p>
                    </div>

                    {/* Visual Progress Steps */}
                    <div className="grid grid-cols-4 gap-2 pt-2">
                      {steps.map((step, idx) => {
                        const completed = stageInfo.index >= idx;
                        const active = stageInfo.index === idx;
                        return (
                          <div key={step.title} className="relative flex flex-col items-start">
                            <div className="w-full flex items-center mb-2">
                              <span
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border shrink-0 ${
                                  completed
                                    ? "bg-black text-white border-black"
                                    : "bg-neutral-100 text-neutral-400 border-neutral-300"
                                } ${active ? "ring-4 ring-black/10" : ""}`}
                              >
                                {completed ? "✓" : idx + 1}
                              </span>
                              {idx < steps.length - 1 && (
                                <div
                                  className={`h-0.5 flex-1 mx-1.5 ${
                                    stageInfo.index > idx ? "bg-black" : "bg-neutral-200"
                                  }`}
                                />
                              )}
                            </div>
                            <span
                              className={`text-xs font-bold ${
                                completed ? "text-black" : "text-neutral-400"
                              }`}
                            >
                              {step.title}
                            </span>
                            <span className="text-[11px] text-neutral-500 leading-tight mt-0.5">
                              {step.subtitle}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Tracking Box */}
                    <div className="rounded-xl bg-[#fafafa] border border-neutral-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                      {order.fulfillment.trackingNumber ? (
                        <>
                          <div className="space-y-1">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 font-bold block">
                              Courier &amp; Tracking Info
                            </span>
                            <div className="text-neutral-800">
                              <strong className="font-semibold">
                                {order.fulfillment.carrier || "Express Courier"}
                              </strong>{" "}
                              &bull; Tracking:{" "}
                              <span className="font-mono font-bold text-black">
                                {order.fulfillment.trackingNumber}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText(order.fulfillment.trackingNumber || "")
                                .catch(() => {});
                              setCopiedTracking(true);
                              setTimeout(() => setCopiedTracking(false), 2000);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-100 font-semibold text-neutral-800 cursor-pointer"
                          >
                            {copiedTracking ? "✓ Copied" : "Copy AWB"}
                          </button>
                        </>
                      ) : (
                        <div className="text-neutral-600">
                          <strong className="text-black block mb-0.5">
                            Shipment AWB Pending
                          </strong>
                          Your order is confirmed and queued for dispatch. You will receive an email update and see live tracking here once shipped.
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Customer Information Card */}
              <div className="bg-white/95 rounded-2xl border border-black/10 shadow-sm p-5 sm:p-6 space-y-4">
                <h2 className="text-base font-extrabold text-black">Customer information</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs leading-relaxed">
                  <div>
                    <h3 className="font-bold text-black mb-1">Shipping address</h3>
                    <p className="text-neutral-600">
                      {order.customer.firstName} {order.customer.lastName}
                      <br />
                      {order.delivery.address}
                      {order.delivery.apartment ? (
                        <>
                          <br />
                          {order.delivery.apartment}
                        </>
                      ) : null}
                      <br />
                      {order.delivery.pinCode} {order.delivery.city} {order.delivery.state}
                      <br />
                      {order.delivery.country}
                    </p>
                  </div>

                  <div>
                    <h3 className="font-bold text-black mb-1">Billing address</h3>
                    <p className="text-neutral-600">
                      {order.customer.firstName} {order.customer.lastName}
                      <br />
                      {order.delivery.address}
                      {order.delivery.apartment ? (
                        <>
                          <br />
                          {order.delivery.apartment}
                        </>
                      ) : null}
                      <br />
                      {order.delivery.pinCode} {order.delivery.city} {order.delivery.state}
                      <br />
                      {order.delivery.country}
                    </p>
                  </div>

                  <div>
                    <h3 className="font-bold text-black mb-1">Payment</h3>
                    <p className="text-neutral-600">
                      {order.payment.method === "cod"
                        ? "Cash on Delivery (COD)"
                        : "Prepaid Online (Razorpay)"}{" "}
                      &bull;{" "}
                      <span className="font-semibold text-black">{order.payment.status}</span>
                    </p>
                  </div>

                  <div>
                    <h3 className="font-bold text-black mb-1">Shipping method</h3>
                    <p className="text-neutral-600">
                      {order.shippingLabel || order.deliveryMethod || "Normal"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Order Summary Column */}
            <div className="bg-white/95 rounded-2xl border border-black/10 shadow-sm p-5 sm:p-6 space-y-4">
              <h2 className="text-base font-extrabold text-black">Order summary</h2>

              <div className="divide-y divide-neutral-200">
                {order.items.map((item, idx) => (
                  <div key={`${item.id}_${idx}`} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.image || "/logo.png"}
                        alt={item.title}
                        className="w-12 h-12 rounded-lg object-cover border border-neutral-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-black truncate">
                          {item.title} &times; {item.quantity}
                        </p>
                        <p className="text-[11px] text-neutral-500 truncate">
                          {item.variantName}
                        </p>
                      </div>
                    </div>
                    <span className="font-bold text-black whitespace-nowrap">
                      {formatRs(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-neutral-200 space-y-2 text-xs">
                <div className="flex justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="font-semibold text-black">{formatRs(order.subtotal)}</span>
                </div>
                {order.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>
                      Discount{order.discountCode ? ` (${order.discountCode})` : ""}
                    </span>
                    <span>-{formatRs(order.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-neutral-600">
                  <span>Shipping</span>
                  <span className="font-semibold text-black">{formatRs(order.shipping || 0)}</span>
                </div>
                <div className="flex justify-between text-neutral-600 pb-2 border-b border-neutral-200">
                  <span>Taxes</span>
                  <span className="font-semibold text-black">Rs. 0.00</span>
                </div>
                <div className="flex justify-between items-baseline pt-1 text-sm font-extrabold text-black">
                  <span>Total</span>
                  <span className="text-lg">{formatRs(order.total)} INR</span>
                </div>
                <div className="flex justify-between text-neutral-600">
                  <span>Total paid today</span>
                  <span className="font-bold text-black">{formatRs(paidToday)} INR</span>
                </div>
                {balanceDue > 0 && (
                  <div className="flex justify-between text-amber-700 font-semibold">
                    <span>Balance due on delivery</span>
                    <span>{formatRs(balanceDue)} INR</span>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-neutral-200 flex flex-col gap-2 text-center">
                <Link
                  href="/setup-guide"
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  View Setup Guide &amp; Software &rarr;
                </Link>
              </div>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
};
