"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  OrderEmailLog,
  OrderItem,
  OrderShippingFee,
  OrderTimelineEvent,
  StoreOrder,
} from "@/lib/data/orders-store";
import type { DetailedProduct } from "@/lib/data/product-catalog";

interface OrderDetailModalProps {
  order: StoreOrder;
  allOrders: StoreOrder[];
  catalogProducts: DetailedProduct[];
  onClose: () => void;
  onSelectOrder: (order: StoreOrder) => void;
  onOrderUpdated: (updatedOrder: StoreOrder, updatedOrders?: StoreOrder[]) => void;
  onPushToShiprocket: (orderId: string) => Promise<void>;
  isPushingShiprocket: boolean;
  shiprocketMessage: string | null;
  onPushToVelocity?: (orderId: string, forceRepush?: boolean) => Promise<void>;
  isPushingVelocity?: boolean;
  velocityMessage?: string | null;
  onCancelOrder: (orderId: string) => Promise<void>;
  onRestoreOrder?: (orderId: string) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  isCancellingOrder: boolean;
  onUpdateStatus: (
    orderId: string,
    updates: {
      fulfillmentStatus?: string;
      paymentStatus?: string;
      trackingNumber?: string;
      carrier?: string;
    }
  ) => Promise<void>;
}

const formatINR = (amount: number) =>
  `₹${(Number(amount) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatOrderDate = (iso: string) => {
  try {
    const d = new Date(iso);
    return `${d.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })} at ${d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
    }).toLowerCase()}`;
  } catch {
    return iso;
  }
};

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  order,
  allOrders,
  catalogProducts,
  onClose,
  onSelectOrder,
  onOrderUpdated,
  onPushToShiprocket,
  isPushingShiprocket,
  shiprocketMessage,
  onPushToVelocity,
  isPushingVelocity = false,
  velocityMessage,
  onCancelOrder,
  onRestoreOrder,
  onDeleteOrder,
  isCancellingOrder,
  onUpdateStatus,
}) => {
  const [mode, setMode] = useState<"detail" | "edit">("detail");
  const [isSaving, setIsSaving] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<string | null>(null);

  // Header action dropdowns
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [collectMenuOpen, setCollectMenuOpen] = useState(false);
  const [fulfillmentMenuOpen, setFulfillmentMenuOpen] = useState(false);

  // Detail inline editors
  const [commentText, setCommentText] = useState("");
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState(order.notes || "");
  const [newTagInput, setNewTagInput] = useState("");
  const [isEditingCustomer, setIsEditingCustomer] = useState(false);
  const [customerDraft, setCustomerDraft] = useState(order.customer);
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState({
    ...order.delivery,
    phone: order.customer.phone,
  });

  // Tracking / dispatch editor
  const [isUpdatingTracking, setIsUpdatingTracking] = useState(false);
  const [trackingCarrier, setTrackingCarrier] = useState(
    order.fulfillment.carrier || "DTDC Surface"
  );
  const [trackingNumber, setTrackingNumber] = useState(
    order.fulfillment.trackingNumber || ""
  );

  // Custom paid amount dialog
  const [isEditingPaidAmount, setIsEditingPaidAmount] = useState(false);
  const [customPaidDraft, setCustomPaidDraft] = useState(
    String(
      order.paidAmount !== undefined
        ? order.paidAmount
        : order.payment.status === "Paid"
          ? order.total
          : 0
    )
  );

  // Edit Order draft states
  const [draftItems, setDraftItems] = useState<OrderItem[]>(order.items || []);
  const [draftDiscount, setDraftDiscount] = useState<number>(order.discount || 0);
  const [draftDiscountCode, setDraftDiscountCode] = useState<string>(
    order.discountCode || ""
  );
  const [draftShippingFees, setDraftShippingFees] = useState<OrderShippingFee[]>(() => {
    if (Array.isArray(order.shippingFees) && order.shippingFees.length > 0) {
      return order.shippingFees;
    }
    return [
      {
        id: "fee_default",
        name: order.shippingLabel || order.deliveryMethod || "Normal",
        amount: order.shipping || 0,
      },
    ];
  });
  const [editReason, setEditReason] = useState("");

  // Edit Order sub-modals
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [showCustomItemModal, setShowCustomItemModal] = useState(false);
  const [customItemTitle, setCustomItemTitle] = useState("");
  const [customItemVariant, setCustomItemVariant] = useState("");
  const [customItemPrice, setCustomItemPrice] = useState("0");
  const [customItemQty, setCustomItemQty] = useState("1");

  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountType, setDiscountType] = useState<"fixed" | "percent">("fixed");
  const [discountValueInput, setDiscountValueInput] = useState(
    String(order.discount || 0)
  );
  const [discountLabelInput, setDiscountLabelInput] = useState(
    order.discountCode || "Custom discount"
  );

  const [showShippingModal, setShowShippingModal] = useState(false);
  const [shippingModalFees, setShippingModalFees] = useState<OrderShippingFee[]>([]);
  const [addingNewShippingFee, setAddingNewShippingFee] = useState(false);
  const [newFeeName, setNewFeeName] = useState("");
  const [newFeeAmount, setNewFeeAmount] = useState("0");

  // View Email / Send Invoice In-Chrome Modal
  const [activeEmailModal, setActiveEmailModal] = useState<{
    title: string;
    kind: OrderEmailLog["kind"];
    subject: string;
    to: string;
    status: "Delivered" | "Failed" | "Ready";
    provider?: string;
    error?: string;
    html: string;
  } | null>(null);
  const [isLoadingEmailModal, setIsLoadingEmailModal] = useState(false);
  const emailPreviewFrameRef = useRef<HTMLIFrameElement>(null);

  // Re-sync local state when active order changes
  useEffect(() => {
    setNotesDraft(order.notes || "");
    setCustomerDraft(order.customer);
    setAddressDraft({ ...order.delivery, phone: order.customer.phone });
    setTrackingCarrier(order.fulfillment.carrier || "DTDC Surface");
    setTrackingNumber(order.fulfillment.trackingNumber || "");
    const initialPaid =
      order.paidAmount !== undefined
        ? order.paidAmount
        : order.payment.status === "Paid"
          ? order.total
          : 0;
    setCustomPaidDraft(String(initialPaid));
    setDraftItems((order.items || []).map((it) => ({ ...it })));
    setDraftDiscount(order.discount || 0);
    setDraftDiscountCode(order.discountCode || "");
    setDraftShippingFees(
      Array.isArray(order.shippingFees) && order.shippingFees.length > 0
        ? order.shippingFees.map((f) => ({ ...f }))
        : [
            {
              id: "fee_default",
              name: order.shippingLabel || order.deliveryMethod || "Normal",
              amount: order.shipping || 0,
            },
          ]
    );
    setEditReason("");
    setStatusFeedback(null);
  }, [order]);

  const showToast = (msg: string) => {
    setStatusFeedback(msg);
    setTimeout(() => setStatusFeedback(null), 3200);
  };

  // Prev/Next index in order list
  const currentOrderIndex = useMemo(
    () => allOrders.findIndex((o) => o.id === order.id),
    [allOrders, order.id]
  );

  const customerOrderCount = useMemo(() => {
    const email = (order.customer.email || "").trim().toLowerCase();
    const phone = (order.customer.phone || "").replace(/\D/g, "").slice(-10);
    return Math.max(
      1,
      allOrders.filter((o) => {
        const oEmail = (o.customer.email || "").trim().toLowerCase();
        const oPhone = (o.customer.phone || "").replace(/\D/g, "").slice(-10);
        return (email && oEmail === email) || (phone && oPhone === phone);
      }).length
    );
  }, [allOrders, order.customer.email, order.customer.phone]);

  // Derived totals for Detail vs Edit mode
  const paidAmount =
    order.paidAmount !== undefined
      ? order.paidAmount
      : order.payment.status === "Paid"
        ? order.total
        : 0;
  const balanceAmount = Math.max(0, order.total - paidAmount);

  const draftSubtotal = useMemo(
    () =>
      draftItems.reduce(
        (sum, item) =>
          sum + Math.max(0, Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1),
        0
      ),
    [draftItems]
  );
  const draftShippingTotal = useMemo(
    () =>
      draftShippingFees.reduce(
        (sum, f) => sum + Math.max(0, Number(f.amount) || 0),
        0
      ),
    [draftShippingFees]
  );
  const draftShippingLabel = useMemo(() => {
    if (draftShippingFees.length === 0) return "Free shipping";
    return draftShippingFees.map((f) => f.name || "Shipping").join(" + ");
  }, [draftShippingFees]);

  const draftTotal = Math.max(0, draftSubtotal - draftDiscount + draftShippingTotal);

  const hasDraftChanges = useMemo(() => {
    const origItemsSig = JSON.stringify(
      (order.items || []).map((i) => ({
        id: i.id,
        title: i.title,
        variantName: i.variantName,
        price: Number(i.price),
        quantity: Number(i.quantity),
      }))
    );
    const draftItemsSig = JSON.stringify(
      draftItems.map((i) => ({
        id: i.id,
        title: i.title,
        variantName: i.variantName,
        price: Number(i.price),
        quantity: Number(i.quantity),
      }))
    );
    const origShipSig = JSON.stringify(
      Array.isArray(order.shippingFees) && order.shippingFees.length > 0
        ? order.shippingFees.map((f) => ({ name: f.name, amount: Number(f.amount) }))
        : [
            {
              name: order.shippingLabel || order.deliveryMethod || "Normal",
              amount: Number(order.shipping || 0),
            },
          ]
    );
    const draftShipSig = JSON.stringify(
      draftShippingFees.map((f) => ({ name: f.name, amount: Number(f.amount) }))
    );

    return (
      origItemsSig !== draftItemsSig ||
      Number(order.discount || 0) !== Number(draftDiscount) ||
      (order.discountCode || "") !== draftDiscountCode ||
      origShipSig !== draftShipSig ||
      Boolean(editReason.trim())
    );
  }, [
    order,
    draftItems,
    draftDiscount,
    draftDiscountCode,
    draftShippingFees,
    editReason,
  ]);

  const persistOrderEdit = async (
    payload: Record<string, unknown>,
    successMsg?: string
  ) => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "editOrder",
          orderId: order.id,
          ...payload,
        }),
      });
      const data = await res.json();
      if (data?.success && data.order) {
        onOrderUpdated(data.order, data.orders);
        if (data.shiprocketSync?.attempted || data.velocitySync?.attempted) {
          const syncNotes: string[] = [];
          if (data.shiprocketSync?.attempted) {
            syncNotes.push(
              data.shiprocketSync.synced
                ? "Synced with Shiprocket"
                : `Shiprocket: ${data.shiprocketSync.error || "check Shiprocket dashboard"}`
            );
          }
          if (data.velocitySync?.attempted) {
            syncNotes.push(
              data.velocitySync.synced
                ? "Synced with Velocity"
                : `Velocity: ${data.velocitySync.error || "check Velocity dashboard"}`
            );
          }
          showToast(`${successMsg || "Order updated"} • ${syncNotes.join(" • ")}`);
        } else if (successMsg) {
          showToast(successMsg);
        }
        return data.order as StoreOrder;
      } else {
        alert(data?.error || "Failed to save order update.");
      }
    } catch {
      alert("Network error saving order changes.");
    } finally {
      setIsSaving(false);
    }
    return null;
  };

  // Timeline events merging saved timeline + system milestones
  const timelineItems: OrderTimelineEvent[] = useMemo(() => {
    const events: OrderTimelineEvent[] = [...(order.timeline || [])];

    if (order.fulfillment.trackingNumber) {
      const hasTrackEvt = events.some((e) =>
        e.message.includes(order.fulfillment.trackingNumber || "")
      );
      if (!hasTrackEvt) {
        events.push({
          id: `sys_fulfill_${order.id}`,
          message: `Fulfilled via ${order.fulfillment.carrier || "Carrier"} • Tracking: ${order.fulfillment.trackingNumber}`,
          createdAt: order.fulfillment.fulfilledAt || order.createdAt,
          type: "fulfillment",
        });
      }
    }

    if (order.cancelled) {
      events.push({
        id: `sys_cancel_${order.id}`,
        message: "Order was cancelled",
        createdAt: order.cancelledAt || order.createdAt,
        type: "system",
      });
    }

    const hasEmailEvent = events.some((e) => e.type === "email" && e.emailLog);
    if (!hasEmailEvent && order.customer?.email) {
      events.push({
        id: `sys_email_${order.id}`,
        message: `Order confirmation email template ready for ${order.customer.firstName} ${order.customer.lastName} (${order.customer.email}).`,
        createdAt: order.createdAt,
        type: "email",
        emailLog: {
          kind: "confirmation",
          subject: `Order #${order.orderNumber} confirmed`,
          to: order.customer.email,
          status: "Ready",
          html: "",
        },
      });
    }

    events.push({
      id: `sys_created_${order.id}`,
      message: `${order.customer.firstName} ${order.customer.lastName} placed this order on ${order.channel || "Online Store"} (${formatINR(order.total)}).`,
      createdAt: order.createdAt,
      type: "system",
    });

    return events.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }, [order]);

  const filteredCatalogProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return catalogProducts;
    return catalogProducts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        (p.variants || []).some((v) => v.name.toLowerCase().includes(q))
    );
  }, [catalogProducts, productSearch]);

  const openShippingFeesModal = () => {
    setShippingModalFees(
      draftShippingFees.map((f) => ({ ...f }))
    );
    setAddingNewShippingFee(false);
    setNewFeeName("");
    setNewFeeAmount("0");
    setShowShippingModal(true);
  };

  const handleSaveEditedOrder = async () => {
    if (draftItems.length === 0) {
      alert("An order must have at least 1 item.");
      return;
    }

    const diffParts: string[] = [];
    if (draftTotal !== order.total) {
      diffParts.push(`Total updated from ${formatINR(order.total)} to ${formatINR(draftTotal)}`);
    }
    if (draftShippingTotal !== order.shipping) {
      diffParts.push(`Shipping set to ${formatINR(draftShippingTotal)} (${draftShippingLabel})`);
    }
    if (draftDiscount !== order.discount) {
      diffParts.push(`Discount set to ${formatINR(draftDiscount)}`);
    }
    if (editReason.trim()) {
      diffParts.push(`Reason: ${editReason.trim()}`);
    }

    const updated = await persistOrderEdit(
      {
        items: draftItems,
        discount: draftDiscount,
        discountCode: draftDiscountCode,
        shipping: draftShippingTotal,
        shippingLabel: draftShippingLabel,
        shippingFees: draftShippingFees,
        reason: editReason.trim() || undefined,
        timelineEvent: {
          message: `Order #${order.orderNumber} edited by Admin`,
          detail: diffParts.length > 0 ? diffParts.join(" • ") : "Updated order line items",
          author: "Admin Staff",
          type: "edit",
        },
      },
      `Order #${order.orderNumber} updated and saved.`
    );

    if (updated) {
      setMode("detail");
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const msg = commentText.trim();
    setCommentText("");
    await persistOrderEdit(
      {
        timelineEvent: {
          message: msg,
          author: "Admin Staff",
          type: "comment",
        },
      },
      "Timeline comment posted."
    );
  };

  const handleAddTag = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = newTagInput.trim();
    if (!cleaned) return;
    const currentTags = Array.isArray(order.tags) ? order.tags : [];
    if (currentTags.includes(cleaned)) {
      setNewTagInput("");
      return;
    }
    setNewTagInput("");
    await persistOrderEdit({ tags: [...currentTags, cleaned] }, `Tag "${cleaned}" added.`);
  };

  const handleRemoveTag = async (tag: string) => {
    const currentTags = Array.isArray(order.tags) ? order.tags : [];
    await persistOrderEdit({
      tags: currentTags.filter((t) => t !== tag),
    });
  };

  const openEmailPreviewModal = async (
    emailLog?: OrderEmailLog,
    fallbackKind: "confirmation" | "invoice" | "shipping" = "confirmation"
  ) => {
    const kind = emailLog?.kind || fallbackKind;
    const title =
      kind === "shipping"
        ? "View shipping confirmation email"
        : kind === "cancellation"
          ? "View order cancellation email"
          : kind === "invoice"
            ? "Send invoice email"
            : "View order confirmation email";

    if (emailLog?.html) {
      setActiveEmailModal({
        title,
        kind,
        subject: emailLog.subject,
        to: emailLog.to || order.customer.email,
        status: emailLog.status,
        provider: emailLog.provider,
        error: emailLog.error,
        html: emailLog.html,
      });
      return;
    }

    setIsLoadingEmailModal(true);
    setActiveEmailModal({
      title,
      kind,
      subject: emailLog?.subject || `Order #${order.orderNumber} confirmed`,
      to: emailLog?.to || order.customer.email,
      status: fallbackKind === "invoice" ? "Ready" : emailLog?.status || "Delivered",
      html: "",
    });
    try {
      const res = await fetch(
        `/api/order?previewOrderId=${encodeURIComponent(order.id)}&kind=${
          kind === "shipping" ? "shipping" : "confirmation"
        }`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (data?.success && data.preview) {
        setActiveEmailModal((prev) =>
          prev
            ? {
                ...prev,
                subject: data.preview.subject,
                html: data.preview.html,
              }
            : null
        );
      }
    } catch {
      // ignore network error cleanly
    } finally {
      setIsLoadingEmailModal(false);
    }
  };

  const handleSendOrResendEmail = async (
    kind: OrderEmailLog["kind"]
  ) => {
    if (!order.customer?.email || !order.customer.email.includes("@")) {
      alert("This order does not have a valid customer email address.");
      return;
    }

    setIsSaving(true);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resendEmail",
          orderId: order.id,
          kind: kind === "shipping" ? "shipping" : kind === "confirmation" ? "confirmation" : "invoice",
        }),
      });
      const data = await res.json();
      if (data.order) {
        onOrderUpdated(data.order, data.orders);
      }
      if (data?.delivered) {
        setActiveEmailModal((prev) =>
          prev ? { ...prev, status: "Delivered", provider: data.provider, error: undefined } : null
        );
        showToast(`✓ Email sent to ${order.customer.email} (${data.provider})`);
      } else {
        setActiveEmailModal((prev) =>
          prev ? { ...prev, status: "Failed", error: data?.error } : null
        );
        showToast(`Email failed: ${data?.error || "Check email settings"}`);
      }
    } catch {
      alert("Network error while sending email.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendInvoice = async () => {
    if (!order.customer?.email || !order.customer.email.includes("@")) {
      alert("This order does not have a valid customer email address.");
      return;
    }
    await openEmailPreviewModal(undefined, "invoice");
  };

  const isCancelled = Boolean(order.cancelled || order.fulfillment.status === "Cancelled");
  const totalQty = order.items.reduce((acc, it) => acc + (it.quantity || 1), 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-6xl bg-[#f1f2f4] rounded-2xl shadow-2xl border border-neutral-300 overflow-hidden flex flex-col max-h-[95vh] text-[#202223]">
        {/* Top Shopify-Style Action Bar */}
        {mode === "detail" ? (
          <div className="bg-white border-b border-neutral-200 px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={onClose}
                className="mt-0.5 w-8 h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-600 hover:text-black cursor-pointer transition-colors"
                title="Back to Orders"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-neutral-500 hidden sm:inline">Orders &rsaquo;</span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-neutral-900 tracking-tight">
                    #{order.orderNumber}
                  </h2>

                  {/* Payment Badge */}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      order.payment.status === "Paid"
                        ? "bg-emerald-100 text-emerald-800"
                        : order.payment.status === "Refunded"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        order.payment.status === "Paid"
                          ? "bg-emerald-600"
                          : order.payment.status === "Refunded"
                            ? "bg-red-600"
                            : "bg-amber-600"
                      }`}
                    />
                    {order.payment.status === "Pending" ? "Payment pending" : order.payment.status}
                  </span>

                  {/* Fulfillment Badge */}
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      isCancelled
                        ? "bg-red-100 text-red-700"
                        : order.fulfillment.status === "Delivered"
                          ? "bg-emerald-100 text-emerald-800"
                          : order.fulfillment.status === "Fulfilled" || order.fulfillment.status === "In Transit"
                            ? "bg-neutral-200 text-neutral-800"
                            : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {order.fulfillment.status}
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {formatOrderDate(order.createdAt)} from {order.channel || "Online Store"}
                </p>
              </div>
            </div>

            {/* Right Toolbar matching Screenshot */}
            <div className="flex flex-wrap items-center gap-2 relative">
              {statusFeedback && (
                <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                  {statusFeedback}
                </span>
              )}

              <button
                type="button"
                onClick={() => setMode("edit")}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer"
              >
                Edit
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  await persistOrderEdit(
                    {
                      fulfillment: {
                        ...order.fulfillment,
                        status: "Unfulfilled",
                      },
                      deliveryStatus: "Not shipped",
                      timelineEvent: {
                        message: `Order #${order.orderNumber} restocked into inventory`,
                        author: "Admin Staff",
                        type: "fulfillment",
                      },
                    },
                    "Order marked as Restocked."
                  );
                }}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                Restock
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={async () => {
                  await persistOrderEdit(
                    {
                      timelineEvent: {
                        message: `Return initiated for Order #${order.orderNumber}`,
                        author: "Admin Staff",
                        type: "fulfillment",
                      },
                    },
                    "Return logged on order timeline."
                  );
                }}
                className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                Return
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMoreActionsOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer inline-flex items-center gap-1"
                >
                  More actions
                  <span className="text-[10px]">▾</span>
                </button>
                {moreActionsOpen && (
                  <div className="absolute right-0 mt-1.5 w-52 bg-white border border-neutral-200 rounded-xl shadow-xl py-1.5 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        setMode("edit");
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer"
                    >
                      ✏️ Edit order items & fees
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        window.print();
                      }}
                      className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer"
                    >
                      🖨️ Print Packing Slip
                    </button>
                    {!isCancelled && !order.shiprocketOrderId && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onPushToShiprocket(order.id);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer"
                      >
                        🚚 Push to Shiprocket
                      </button>
                    )}
                    {!isCancelled && Boolean(order.shiprocketOrderId) && (
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={async () => {
                          setMoreActionsOpen(false);
                          await persistOrderEdit(
                            {
                              shipping: order.shipping,
                              syncTarget: "shiprocket",
                            },
                            "Shiprocket sync complete"
                          );
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer disabled:opacity-50"
                      >
                        🔄 Sync order changes to Shiprocket
                      </button>
                    )}
                    {!isCancelled && !order.velocityOrderId && onPushToVelocity && (
                      <button
                        type="button"
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onPushToVelocity(order.id);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer"
                      >
                        ⚡ Push to Velocity
                      </button>
                    )}
                    {!isCancelled && Boolean(order.velocityOrderId) && (
                      <>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={async () => {
                            setMoreActionsOpen(false);
                            await persistOrderEdit(
                              {
                                shipping: order.shipping,
                                syncTarget: "velocity",
                              },
                              "Velocity sync complete"
                            );
                          }}
                          className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-medium cursor-pointer disabled:opacity-50"
                        >
                          🔄 Sync order changes to Velocity
                        </button>
                        {onPushToVelocity && (
                          <button
                            type="button"
                            disabled={isPushingVelocity}
                            onClick={() => {
                              setMoreActionsOpen(false);
                              onPushToVelocity(order.id, true);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-blue-50 text-[#0f62fe] font-semibold cursor-pointer disabled:opacity-50"
                          >
                            ⚡ Re-push to Velocity
                          </button>
                        )}
                      </>
                    )}
                    {!isCancelled && (
                      <button
                        type="button"
                        disabled={isCancellingOrder}
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onCancelOrder(order.id);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-amber-50 text-amber-700 font-semibold cursor-pointer"
                      >
                        ✕ Cancel order
                      </button>
                    )}
                    {isCancelled && onRestoreOrder && (
                      <button
                        type="button"
                        disabled={isCancellingOrder}
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onRestoreOrder(order.id);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-emerald-50 text-emerald-700 font-semibold cursor-pointer disabled:opacity-50"
                      >
                        ♻️ Re-add order live
                      </button>
                    )}
                    {onDeleteOrder && (
                      <button
                        type="button"
                        disabled={isCancellingOrder}
                        onClick={() => {
                          setMoreActionsOpen(false);
                          onDeleteOrder(order.id);
                        }}
                        className="w-full text-left px-3.5 py-2 hover:bg-red-50 text-red-600 font-semibold cursor-pointer border-t border-neutral-100"
                      >
                        🗑 Delete order permanently
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Prev / Next order */}
              <div className="hidden sm:flex items-center border border-neutral-300 rounded-lg overflow-hidden bg-white">
                <button
                  type="button"
                  disabled={currentOrderIndex <= 0}
                  onClick={() => {
                    if (currentOrderIndex > 0) onSelectOrder(allOrders[currentOrderIndex - 1]);
                  }}
                  className="px-2.5 py-1.5 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer text-xs border-r border-neutral-200"
                  title="Previous Order"
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  disabled={currentOrderIndex === -1 || currentOrderIndex >= allOrders.length - 1}
                  onClick={() => {
                    if (currentOrderIndex >= 0 && currentOrderIndex < allOrders.length - 1) {
                      onSelectOrder(allOrders[currentOrderIndex + 1]);
                    }
                  }}
                  className="px-2.5 py-1.5 hover:bg-neutral-100 disabled:opacity-35 cursor-pointer text-xs"
                  title="Next Order"
                >
                  &rsaquo;
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Edit Order Header matching Screenshot 2 */
          <div className="bg-white border-b border-neutral-200 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setMode("detail")}
                className="mt-0.5 w-8 h-8 rounded-lg hover:bg-neutral-100 flex items-center justify-center text-neutral-600 hover:text-black cursor-pointer"
                title="Back to Order Detail"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-neutral-900">
                  Edit order <span className="text-neutral-500 font-semibold text-sm">#{order.orderNumber}</span>
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {formatOrderDate(order.createdAt)} from {order.channel || "Online Store"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-500 hover:text-black text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {mode === "detail" ? (
            /* ====================== ORDER DETAIL VIEW (Screenshot 1) ====================== */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {/* Left 2 Columns */}
              <div className="lg:col-span-2 space-y-5">
                {/* 1. Fulfillment Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          order.fulfillment.status === "Fulfilled" ||
                          order.fulfillment.status === "Delivered" ||
                          order.fulfillment.status === "In Transit"
                            ? "bg-neutral-100 text-neutral-800"
                            : isCancelled
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {order.fulfillment.status}
                      </span>
                      <span className="text-xs font-mono text-neutral-500 font-semibold">
                        #{order.orderNumber}-F1
                      </span>
                    </div>

                    <div className="flex items-center gap-2 relative">
                      <button
                        type="button"
                        onClick={() => setFulfillmentMenuOpen((v) => !v)}
                        className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-500 flex items-center justify-center cursor-pointer"
                        title="Fulfillment options"
                      >
                        •••
                      </button>
                      {fulfillmentMenuOpen && (
                        <div className="absolute right-0 top-8 w-48 bg-white border border-neutral-200 rounded-xl shadow-xl py-1.5 z-20 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setFulfillmentMenuOpen(false);
                              setIsUpdatingTracking(true);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            Edit tracking number
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              setFulfillmentMenuOpen(false);
                              await onUpdateStatus(order.id, { fulfillmentStatus: "In Transit" });
                              showToast("Marked In Transit");
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            Mark as In transit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFulfillmentMenuOpen(false);
                              setMode("edit");
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 cursor-pointer"
                          >
                            Edit items
                          </button>
                        </div>
                      )}

                      {!isCancelled && order.fulfillment.status !== "Delivered" && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (order.fulfillment.status === "Unfulfilled") {
                              setIsUpdatingTracking((v) => !v);
                            } else {
                              await onUpdateStatus(order.id, { fulfillmentStatus: "Delivered" });
                              showToast("Marked as Delivered");
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer"
                        >
                          {order.fulfillment.status === "Unfulfilled"
                            ? "Fulfill item"
                            : "Mark as delivered"}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Tracking Info or Editor */}
                  <div className="rounded-xl border border-neutral-200 p-3.5 space-y-3 bg-[#fafafa]">
                    {(order.fulfillment.trackingNumber || order.deliveryStatus) && !isUpdatingTracking ? (
                      <div className="space-y-1.5 text-xs">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold text-[11px]">
                          {order.deliveryStatus || order.fulfillment.status}
                        </span>
                        {order.fulfillment.fulfilledAt && (
                          <div className="text-neutral-600 flex items-center gap-1.5">
                            <span>📅</span>
                            <span>
                              {new Date(order.fulfillment.fulfilledAt).toLocaleDateString("en-US", {
                                month: "long",
                                day: "numeric",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                        )}
                        <div className="text-neutral-700 flex items-center justify-between gap-2">
                          <span>
                            🚚 {order.fulfillment.carrier || "Carrier"} tracking:{" "}
                            <span className="font-mono font-bold underline">
                              {order.fulfillment.trackingNumber || "Pending"}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsUpdatingTracking(true)}
                            className="text-blue-600 hover:underline font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {isUpdatingTracking && (
                      <div className="p-3 bg-white border border-neutral-200 rounded-lg space-y-2.5 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={trackingCarrier}
                            onChange={(e) => setTrackingCarrier(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white"
                          >
                            <option value="DTDC Surface">DTDC Surface</option>
                            <option value="BlueDart Express">BlueDart Express</option>
                            <option value="Delhivery Surface">Delhivery Surface</option>
                            <option value="Shadowfax">Shadowfax</option>
                            <option value="Xpressbees">Xpressbees</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Tracking / AWB Number"
                            value={trackingNumber}
                            onChange={(e) => setTrackingNumber(e.target.value)}
                            className="w-full px-2.5 py-2 rounded-lg border border-neutral-300 bg-white"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsUpdatingTracking(false)}
                            className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white text-neutral-700 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await onUpdateStatus(order.id, {
                                fulfillmentStatus: "Fulfilled",
                                carrier: trackingCarrier,
                                trackingNumber:
                                  trackingNumber.trim() ||
                                  `AWB-${Math.floor(100000 + Math.random() * 900000)}`,
                              });
                              setIsUpdatingTracking(false);
                              showToast("Tracking saved.");
                            }}
                            className="px-3.5 py-1.5 rounded-lg bg-black text-white font-semibold cursor-pointer"
                          >
                            Save tracking
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Line Items inside Fulfillment Card */}
                    <div className="divide-y divide-neutral-200 bg-white rounded-lg border border-neutral-200">
                      {order.items.map((item, idx) => (
                        <div
                          key={`${item.id}_${idx}`}
                          className="p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={item.image || "/logo.png"}
                              alt={item.title}
                              className="w-11 h-11 rounded-lg object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-neutral-900 truncate">
                                {item.title}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 font-medium text-[11px]">
                                  {item.variantName || "Default"}
                                </span>
                                {item.sku && (
                                  <span className="font-mono text-[11px] text-neutral-500">
                                    {item.sku}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-4 shrink-0 text-right">
                            <div>
                              <div className="text-neutral-800 font-medium">
                                {formatINR(item.price)} &times; {item.quantity}
                              </div>
                              {item.compareAtPrice && item.compareAtPrice > item.price && (
                                <div className="text-[11px] text-neutral-400 line-through">
                                  {formatINR(item.compareAtPrice)}
                                </div>
                              )}
                            </div>
                            <div className="font-bold text-neutral-900 min-w-[76px]">
                              {formatINR(item.price * item.quantity)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Re-add cancelled order live bar */}
                    {isCancelled && onRestoreOrder && (
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                        <span className="text-[11px] font-medium text-emerald-900">
                          Order cancelled — re-add live to resend emails &amp; sync with Velocity + Shiprocket
                        </span>
                        <button
                          type="button"
                          disabled={isCancellingOrder}
                          onClick={() => onRestoreOrder(order.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isCancellingOrder ? "Restoring..." : "♻️ Re-add Order Live"}
                        </button>
                      </div>
                    )}

                    {/* Quick Shiprocket & Velocity push bars when not pushed yet */}
                    {!isCancelled && !order.shiprocketOrderId && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-neutral-500">
                          Ready for courier dispatch via Shiprocket
                        </span>
                        <button
                          type="button"
                          disabled={isPushingShiprocket}
                          onClick={() => onPushToShiprocket(order.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#6930c3] hover:bg-[#5621ad] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isPushingShiprocket ? "Creating..." : "🚚 Push to Shiprocket"}
                        </button>
                      </div>
                    )}
                    {shiprocketMessage && (
                      <div className="p-2.5 rounded-lg bg-neutral-100 border border-neutral-200 text-[11px] font-medium text-neutral-800">
                        {shiprocketMessage}
                      </div>
                    )}
                    {!isCancelled && !order.velocityOrderId && onPushToVelocity && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-neutral-500">
                          Ready for courier dispatch via Velocity Shipping
                        </span>
                        <button
                          type="button"
                          disabled={isPushingVelocity}
                          onClick={() => onPushToVelocity(order.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0f62fe] hover:bg-[#0043ce] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isPushingVelocity ? "Creating..." : "⚡ Push to Velocity"}
                        </button>
                      </div>
                    )}
                    {order.velocityOrderId && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="text-[11px] text-neutral-600 font-medium">
                          ✓ Velocity Order: <span className="font-mono">{order.velocityOrderId}</span>
                          {order.velocityShipmentId ? ` • Shipment: ${order.velocityShipmentId}` : ""}
                        </div>
                        {!isCancelled && onPushToVelocity && (
                          <button
                            type="button"
                            disabled={isPushingVelocity}
                            onClick={() => onPushToVelocity(order.id, true)}
                            className="px-2.5 py-1 rounded-md border border-[#0f62fe]/30 bg-blue-50 hover:bg-blue-100 text-[#0f62fe] text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                            title="Re-push / create fresh order on Velocity Shipping"
                          >
                            {isPushingVelocity ? "Pushing..." : "⚡ Re-push to Velocity"}
                          </button>
                        )}
                      </div>
                    )}
                    {velocityMessage && (
                      <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] font-medium text-blue-900">
                        {velocityMessage}
                      </div>
                    )}
                  </div>
                </div>

                {/* 2. Payment Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold ${
                        order.payment.status === "Paid"
                          ? "bg-emerald-100 text-emerald-800"
                          : order.payment.status === "Refunded"
                            ? "bg-red-100 text-red-700"
                            : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {order.payment.status === "Pending" ? "Payment pending" : order.payment.status}
                    </span>

                    <div className="flex items-center gap-2 relative">
                      <button
                        type="button"
                        onClick={handleSendInvoice}
                        className="px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer"
                      >
                        Send invoice
                      </button>

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setCollectMenuOpen((v) => !v)}
                          className="px-3.5 py-1.5 rounded-lg bg-neutral-900 hover:bg-black text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
                        >
                          Collect payment
                          <span className="text-[10px]">▾</span>
                        </button>

                        {collectMenuOpen && (
                          <div className="absolute right-0 mt-1.5 w-52 bg-white border border-neutral-200 rounded-xl shadow-xl py-1.5 z-20 text-xs">
                            <button
                              type="button"
                              onClick={async () => {
                                setCollectMenuOpen(false);
                                await persistOrderEdit(
                                  {
                                    payment: { status: "Paid" },
                                    paidAmount: order.total,
                                    timelineEvent: {
                                      message: `Marked payment of ${formatINR(order.total)} as Paid`,
                                      author: "Admin Staff",
                                      type: "payment",
                                    },
                                  },
                                  "Marked as Paid"
                                );
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 font-semibold text-emerald-700 cursor-pointer"
                            >
                              ✓ Mark as paid ({formatINR(order.total)})
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCollectMenuOpen(false);
                                setIsEditingPaidAmount(true);
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 cursor-pointer"
                            >
                              Record custom amount paid
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setCollectMenuOpen(false);
                                await persistOrderEdit(
                                  {
                                    payment: { status: "Pending" },
                                    paidAmount: 0,
                                  },
                                  "Marked Payment Pending"
                                );
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 cursor-pointer"
                            >
                              Mark as payment pending
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                setCollectMenuOpen(false);
                                await persistOrderEdit(
                                  {
                                    payment: { status: "Refunded" },
                                    paidAmount: 0,
                                    timelineEvent: {
                                      message: `Marked order payment as Refunded`,
                                      author: "Admin Staff",
                                      type: "payment",
                                    },
                                  },
                                  "Marked as Refunded"
                                );
                              }}
                              className="w-full text-left px-3.5 py-2 hover:bg-red-50 text-red-600 cursor-pointer"
                            >
                              Mark as refunded
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {isEditingPaidAmount && (
                    <div className="p-3 rounded-lg bg-neutral-50 border border-neutral-200 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-neutral-700">Paid amount (₹):</span>
                      <input
                        type="number"
                        min={0}
                        value={customPaidDraft}
                        onChange={(e) => setCustomPaidDraft(e.target.value)}
                        className="w-32 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const amt = Math.max(0, Number(customPaidDraft) || 0);
                          setIsEditingPaidAmount(false);
                          await persistOrderEdit(
                            {
                              paidAmount: amt,
                              payment: {
                                status: amt >= order.total ? "Paid" : "Pending",
                              },
                              timelineEvent: {
                                message: `Recorded payment of ${formatINR(amt)}`,
                                author: "Admin Staff",
                                type: "payment",
                              },
                            },
                            "Recorded payment amount."
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-black text-white font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingPaidAmount(false)}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Pricing Breakdown Table matching Screenshot */}
                  <div className="border border-neutral-200 rounded-xl p-4 space-y-2.5 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-neutral-700 font-medium">Subtotal</span>
                      <span className="text-neutral-500">
                        {totalQty} {totalQty === 1 ? "item" : "items"}
                      </span>
                      <span className="text-right font-medium text-neutral-900">
                        {formatINR(order.subtotal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-neutral-700 font-medium">Discount</span>
                      <span className="text-neutral-500 font-mono">
                        {order.discountCode || "—"}
                      </span>
                      <span className="text-right font-medium text-neutral-900">
                        {order.discount > 0 ? `-${formatINR(order.discount)}` : formatINR(0)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <span className="text-neutral-700 font-medium">Shipping</span>
                      <span className="text-neutral-500 truncate">
                        {order.shippingLabel || order.deliveryMethod || "Normal"}
                      </span>
                      <span className="text-right font-medium text-neutral-900">
                        {formatINR(order.shipping)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-200 text-sm font-bold text-neutral-950">
                      <span>Total</span>
                      <span />
                      <span className="text-right">{formatINR(order.total)}</span>
                    </div>

                    <div className="pt-2 border-t border-neutral-200 space-y-1.5">
                      <div className="flex justify-between text-neutral-700">
                        <span>Paid</span>
                        <span className="font-medium">{formatINR(paidAmount)}</span>
                      </div>
                      <div className="flex justify-between text-neutral-900 font-semibold">
                        <span>Balance</span>
                        <span>{formatINR(balanceAmount)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Timeline Card matching Screenshot */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-4">
                  <h3 className="text-sm font-bold text-neutral-900">Timeline</h3>

                  <form
                    onSubmit={handlePostComment}
                    className="border border-neutral-200 rounded-xl overflow-hidden bg-white shadow-2xs"
                  >
                    <div className="p-3 flex items-center gap-3">
                      <span className="w-7 h-7 rounded-md bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        AK
                      </span>
                      <input
                        type="text"
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="Leave a comment..."
                        className="flex-1 text-xs text-neutral-900 placeholder:text-neutral-400 outline-none bg-transparent"
                      />
                    </div>
                    <div className="px-3 py-2 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between">
                      <span className="text-[11px] text-neutral-500">
                        Only you and other staff can see comments
                      </span>
                      <button
                        type="submit"
                        disabled={!commentText.trim() || isSaving}
                        className="px-3 py-1 rounded-lg bg-neutral-900 text-white text-xs font-semibold disabled:bg-neutral-200 disabled:text-neutral-400 cursor-pointer"
                      >
                        Post
                      </button>
                    </div>
                  </form>

                  <div className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-neutral-200">
                    {timelineItems.map((evt) => (
                      <div key={evt.id} className="relative text-xs">
                        <span
                          className={`absolute -left-5 top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                            evt.emailLog?.status === "Delivered"
                              ? "bg-emerald-500"
                              : evt.emailLog?.status === "Failed"
                                ? "bg-red-500"
                                : "bg-neutral-400"
                          }`}
                        />
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium text-neutral-800 leading-relaxed">
                                {evt.message}
                              </p>
                              {evt.emailLog && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    evt.emailLog.status === "Delivered"
                                      ? "bg-emerald-100 text-emerald-800"
                                      : evt.emailLog.status === "Failed"
                                        ? "bg-red-100 text-red-700"
                                        : "bg-sky-100 text-sky-800"
                                  }`}
                                >
                                  {evt.emailLog.status === "Delivered"
                                    ? "✓ Delivered"
                                    : evt.emailLog.status === "Failed"
                                      ? "✕ Failed"
                                      : "Ready"}
                                </span>
                              )}
                            </div>
                            {evt.detail && (
                              <p className="text-[11px] text-neutral-500">{evt.detail}</p>
                            )}
                            {evt.emailLog && (
                              <button
                                type="button"
                                onClick={() => openEmailPreviewModal(evt.emailLog)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-200/80 hover:bg-neutral-300 text-neutral-800 font-semibold text-[11px] cursor-pointer transition-colors"
                              >
                                View email
                              </button>
                            )}
                          </div>
                          <span className="text-[11px] text-neutral-400 shrink-0 whitespace-nowrap">
                            {new Date(evt.createdAt).toLocaleString("en-IN", {
                              day: "numeric",
                              month: "short",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Sidebar Column */}
              <div className="space-y-4">
                {/* Customer Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-neutral-900">
                      {order.customer.firstName} {order.customer.lastName}
                    </h4>
                    <button
                      type="button"
                      onClick={() => setIsEditingCustomer((v) => !v)}
                      className="text-neutral-500 hover:text-black cursor-pointer px-1"
                      title="Edit customer details"
                    >
                      •••
                    </button>
                  </div>

                  {!isEditingCustomer ? (
                    <div className="space-y-1.5 text-neutral-600">
                      <div>🛒 {customerOrderCount} {customerOrderCount === 1 ? "order" : "orders"}</div>
                      {order.customer.email && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{order.customer.email}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(order.customer.email).catch(() => {});
                              showToast("Email copied");
                            }}
                            className="text-[10px] text-neutral-400 hover:text-black cursor-pointer"
                          >
                            Copy
                          </button>
                        </div>
                      )}
                      {order.customer.phone && (
                        <div className="font-mono text-neutral-700">{order.customer.phone}</div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2 pt-1">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={customerDraft.firstName}
                          onChange={(e) =>
                            setCustomerDraft((c) => ({ ...c, firstName: e.target.value }))
                          }
                          placeholder="First name"
                          className="px-2 py-1.5 rounded border border-neutral-300"
                        />
                        <input
                          type="text"
                          value={customerDraft.lastName}
                          onChange={(e) =>
                            setCustomerDraft((c) => ({ ...c, lastName: e.target.value }))
                          }
                          placeholder="Last name"
                          className="px-2 py-1.5 rounded border border-neutral-300"
                        />
                      </div>
                      <input
                        type="email"
                        value={customerDraft.email}
                        onChange={(e) =>
                          setCustomerDraft((c) => ({ ...c, email: e.target.value }))
                        }
                        placeholder="Email"
                        className="w-full px-2 py-1.5 rounded border border-neutral-300"
                      />
                      <input
                        type="text"
                        value={customerDraft.phone}
                        onChange={(e) =>
                          setCustomerDraft((c) => ({ ...c, phone: e.target.value }))
                        }
                        placeholder="Phone"
                        className="w-full px-2 py-1.5 rounded border border-neutral-300 font-mono"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingCustomer(false)}
                          className="px-2.5 py-1 rounded border border-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await persistOrderEdit(
                              { customer: customerDraft },
                              "Customer updated."
                            );
                            setIsEditingCustomer(false);
                          }}
                          className="px-3 py-1 rounded bg-black text-white font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Notes Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-neutral-900">Notes</h4>
                    <button
                      type="button"
                      onClick={() => setIsEditingNotes((v) => !v)}
                      className="text-neutral-500 hover:text-black font-bold cursor-pointer px-1"
                    >
                      {isEditingNotes ? "✕" : "+"}
                    </button>
                  </div>
                  {!isEditingNotes ? (
                    <p className="text-neutral-600 whitespace-pre-wrap">
                      {order.notes || "No notes"}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        placeholder="Add order notes..."
                        className="w-full p-2 rounded-lg border border-neutral-300 outline-none focus:border-black"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditingNotes(false)}
                          className="px-2.5 py-1 rounded border border-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await persistOrderEdit({ notes: notesDraft }, "Notes saved.");
                            setIsEditingNotes(false);
                          }}
                          className="px-3 py-1 rounded bg-black text-white font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Shipping and Billing Address Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-neutral-900">Shipping and billing address</h4>
                    <button
                      type="button"
                      onClick={() => setIsEditingAddress((v) => !v)}
                      className="text-neutral-500 hover:text-black cursor-pointer px-1"
                    >
                      •••
                    </button>
                  </div>

                  {!isEditingAddress ? (
                    <div className="text-neutral-600 leading-relaxed space-y-0.5">
                      <p className="font-medium text-neutral-900">
                        {order.customer.firstName} {order.customer.lastName}
                      </p>
                      <p>{order.delivery.address}</p>
                      {order.delivery.apartment && <p>{order.delivery.apartment}</p>}
                      <p>
                        {order.delivery.pinCode} {order.delivery.city} {order.delivery.state}
                      </p>
                      <p>{order.delivery.country}</p>
                      {order.customer.phone && (
                        <p className="font-mono pt-1">{order.customer.phone}</p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={addressDraft.address}
                        onChange={(e) =>
                          setAddressDraft((a) => ({ ...a, address: e.target.value }))
                        }
                        placeholder="Street Address"
                        className="w-full px-2 py-1.5 rounded border border-neutral-300"
                      />
                      <input
                        type="text"
                        value={addressDraft.apartment || ""}
                        onChange={(e) =>
                          setAddressDraft((a) => ({ ...a, apartment: e.target.value }))
                        }
                        placeholder="Apartment / Landmark"
                        className="w-full px-2 py-1.5 rounded border border-neutral-300"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={addressDraft.city}
                          onChange={(e) =>
                            setAddressDraft((a) => ({ ...a, city: e.target.value }))
                          }
                          placeholder="City"
                          className="px-2 py-1.5 rounded border border-neutral-300"
                        />
                        <input
                          type="text"
                          value={addressDraft.state}
                          onChange={(e) =>
                            setAddressDraft((a) => ({ ...a, state: e.target.value }))
                          }
                          placeholder="State"
                          className="px-2 py-1.5 rounded border border-neutral-300"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={addressDraft.pinCode}
                          onChange={(e) =>
                            setAddressDraft((a) => ({ ...a, pinCode: e.target.value }))
                          }
                          placeholder="PIN Code"
                          className="px-2 py-1.5 rounded border border-neutral-300 font-mono"
                        />
                        <input
                          type="text"
                          value={addressDraft.country}
                          onChange={(e) =>
                            setAddressDraft((a) => ({ ...a, country: e.target.value }))
                          }
                          placeholder="Country"
                          className="px-2 py-1.5 rounded border border-neutral-300"
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsEditingAddress(false)}
                          className="px-2.5 py-1 rounded border border-neutral-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await persistOrderEdit(
                              {
                                delivery: {
                                  address: addressDraft.address,
                                  apartment: addressDraft.apartment,
                                  city: addressDraft.city,
                                  state: addressDraft.state,
                                  pinCode: addressDraft.pinCode,
                                  country: addressDraft.country,
                                },
                              },
                              "Shipping address updated."
                            );
                            setIsEditingAddress(false);
                          }}
                          className="px-3 py-1 rounded bg-black text-white font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Conversion Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 space-y-2.5 text-xs">
                  <h4 className="font-bold text-neutral-900">Conversion</h4>
                  <div className="space-y-1.5 text-neutral-600">
                    <div className="flex justify-between">
                      <span>Payment method</span>
                      <span className="font-semibold text-neutral-900 uppercase">
                        {order.payment.method}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Channel</span>
                      <span className="font-medium text-neutral-900">
                        {order.channel || "Online Store"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Source</span>
                      <span className="font-medium text-neutral-900">
                        {order.referrer || "Direct to store"}
                      </span>
                    </div>
                    {order.shiprocketOrderId && (
                      <div className="flex justify-between">
                        <span>Shiprocket ID</span>
                        <span className="font-mono font-bold text-neutral-900">
                          {order.shiprocketOrderId}
                        </span>
                      </div>
                    )}
                    {order.velocityOrderId && (
                      <div className="flex justify-between">
                        <span>Velocity ID</span>
                        <span className="font-mono font-bold text-neutral-900">
                          {order.velocityOrderId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Tags Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 space-y-2.5 text-xs">
                  <h4 className="font-bold text-neutral-900">Tags</h4>
                  <form onSubmit={handleAddTag} className="flex gap-1.5">
                    <input
                      type="text"
                      value={newTagInput}
                      onChange={(e) => setNewTagInput(e.target.value)}
                      placeholder="Add tag..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 outline-none focus:border-black"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-semibold text-neutral-800 cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                  {order.tags && order.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {order.tags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-100 border border-neutral-200 text-neutral-800 font-medium"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            &times;
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* ====================== EDIT ORDER VIEW (Screenshot 2) ====================== */
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {/* Left 2 Columns: Items + Payment + Reason for Edit */}
              <div className="lg:col-span-2 space-y-5">
                {/* Items Card */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 text-xs font-semibold">
                      {order.fulfillment.status}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowCustomItemModal(true)}
                        className="px-3 py-1.5 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer"
                      >
                        + Custom item
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowProductPicker(true)}
                        className="px-3 py-1.5 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 shadow-2xs cursor-pointer"
                      >
                        + Product
                      </button>
                    </div>
                  </div>

                  {/* Draft Item Rows */}
                  <div className="divide-y divide-neutral-200 border border-neutral-200 rounded-xl overflow-hidden">
                    {draftItems.map((item, idx) => (
                      <div
                        key={`${item.id}_${idx}`}
                        className="p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs bg-white"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <img
                            src={item.image || "/logo.png"}
                            alt={item.title}
                            className="w-11 h-11 rounded-lg object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-neutral-900 truncate">
                              {item.title}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 font-medium text-[11px]">
                                {item.variantName || "Default"}
                              </span>
                              {item.sku && (
                                <span className="font-mono text-[11px] text-neutral-500">
                                  {item.sku}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="flex items-center gap-1 text-blue-600 font-semibold">
                            <span>₹</span>
                            <input
                              type="number"
                              min={0}
                              value={item.price}
                              onChange={(e) => {
                                const val = Math.max(0, Number(e.target.value) || 0);
                                setDraftItems((prev) =>
                                  prev.map((row, rIdx) =>
                                    rIdx === idx ? { ...row, price: val } : row
                                  )
                                );
                              }}
                              className="w-20 px-2 py-1 rounded-lg border border-neutral-300 text-neutral-900 font-mono text-xs"
                              title="Edit unit price"
                            />
                          </div>

                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) => {
                              const q = Math.max(1, Number(e.target.value) || 1);
                              setDraftItems((prev) =>
                                prev.map((row, rIdx) =>
                                  rIdx === idx ? { ...row, quantity: q } : row
                                )
                              );
                            }}
                            className="w-16 px-2.5 py-1.5 rounded-lg border border-neutral-300 text-center font-semibold text-neutral-900"
                          />

                          <span className="font-semibold text-neutral-900 min-w-[78px] text-right">
                            {formatINR(item.price * item.quantity)}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setDraftItems((prev) => prev.filter((_, rIdx) => rIdx !== idx));
                            }}
                            className="w-6 h-6 rounded-full hover:bg-red-50 text-neutral-400 hover:text-red-600 flex items-center justify-center text-sm cursor-pointer"
                            title="Remove item"
                          >
                            &times;
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Payment Card (Screenshot 2) */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs overflow-hidden">
                  <div className="p-4 sm:p-5 space-y-3 text-xs">
                    <h3 className="text-sm font-bold text-neutral-900">Payment</h3>

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <span className="text-neutral-700 font-medium">Subtotal</span>
                      <span />
                      <span className="text-right font-medium text-neutral-900">
                        {formatINR(draftSubtotal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 items-center">
                      <button
                        type="button"
                        onClick={() => setShowDiscountModal(true)}
                        className="text-left text-blue-600 hover:underline font-medium cursor-pointer"
                      >
                        Add custom discount
                      </button>
                      <span className="text-neutral-500 font-mono truncate">
                        {draftDiscountCode}
                      </span>
                      <span className="text-right font-medium text-neutral-900">
                        {draftDiscount > 0 ? `-${formatINR(draftDiscount)}` : formatINR(0)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 items-center">
                      <button
                        type="button"
                        onClick={openShippingFeesModal}
                        className="text-left text-blue-600 hover:underline font-medium cursor-pointer"
                      >
                        Edit shipping fees
                      </button>
                      <span className="text-neutral-600 truncate">{draftShippingLabel}</span>
                      <span className="text-right font-medium text-neutral-900">
                        {formatINR(draftShippingTotal)}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-200 text-sm font-bold text-neutral-950">
                      <span>Total</span>
                      <span />
                      <span className="text-right">{formatINR(draftTotal)}</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-neutral-200 text-neutral-700">
                      <span>Paid</span>
                      <span />
                      <span className="text-right font-medium">{formatINR(paidAmount)}</span>
                    </div>
                  </div>

                  <div className="px-4 sm:px-5 py-3 bg-[#f7f7f8] border-t border-neutral-200 text-[11px] text-neutral-600">
                    Taxes are estimated until you update the order
                  </div>
                </div>

                {/* Reason for edit Card (Screenshot 2) */}
                <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-2">
                  <h3 className="text-sm font-bold text-neutral-900">Reason for edit</h3>
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder="e.g., Customer requested faster shipping or swapped variant"
                    className="w-full px-3 py-2 rounded-xl border border-neutral-300 text-xs outline-none focus:border-black"
                  />
                  <p className="text-[11px] text-neutral-500">Only visible to staff</p>
                </div>
              </div>

              {/* Right Column: Summary Panel (Screenshot 2) */}
              <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-neutral-900">Summary</h3>

                {!hasDraftChanges ? (
                  <p className="text-xs text-neutral-500">No changes have been made</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between text-neutral-600">
                      <span>Updated subtotal</span>
                      <span className="font-semibold text-neutral-900">
                        {formatINR(draftSubtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-600">
                      <span>Discount</span>
                      <span className="font-semibold text-neutral-900">
                        {draftDiscount > 0 ? `-${formatINR(draftDiscount)}` : formatINR(0)}
                      </span>
                    </div>
                    <div className="flex justify-between text-neutral-600">
                      <span>Shipping ({draftShippingLabel})</span>
                      <span className="font-semibold text-neutral-900">
                        {formatINR(draftShippingTotal)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-neutral-200 flex justify-between font-bold text-neutral-950 text-sm">
                      <span>Updated total</span>
                      <span>{formatINR(draftTotal)}</span>
                    </div>
                    {draftTotal !== order.total && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium">
                        {draftTotal > order.total
                          ? `Customer owes ${formatINR(draftTotal - paidAmount)} total balance`
                          : `Order total reduced by ${formatINR(order.total - draftTotal)}`}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  <button
                    type="button"
                    disabled={!hasDraftChanges || isSaving}
                    onClick={handleSaveEditedOrder}
                    className={`w-full py-2 rounded-full text-xs font-semibold transition-colors ${
                      hasDraftChanges && !isSaving
                        ? "bg-black hover:bg-neutral-800 text-white cursor-pointer"
                        : "bg-neutral-200 text-neutral-400 cursor-not-allowed"
                    }`}
                  >
                    {isSaving ? "Updating order..." : "Update order"}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode("detail")}
                    className="w-full py-2 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    Cancel edit
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ====================== SUB-MODAL 1: EDIT SHIPPING FEES (Screenshot 3) ====================== */}
      {showShippingModal && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden text-neutral-900">
            <div className="px-6 py-4 flex items-center justify-between border-b border-neutral-100">
              <h3 className="text-base font-bold text-neutral-900">Edit shipping fees</h3>
              <button
                type="button"
                onClick={() => setShowShippingModal(false)}
                className="w-8 h-8 rounded-full border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-3">
              {shippingModalFees.length === 0 ? (
                <p className="text-xs text-neutral-500 py-2">
                  No shipping fees attached. Add one below or click Done for Free Shipping (₹0.00).
                </p>
              ) : (
                shippingModalFees.map((fee, idx) => (
                  <div
                    key={fee.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="text"
                        value={fee.name}
                        onChange={(e) => {
                          const name = e.target.value;
                          setShippingModalFees((prev) =>
                            prev.map((f, fIdx) => (fIdx === idx ? { ...f, name } : f))
                          );
                        }}
                        className="font-medium text-neutral-900 outline-none bg-transparent border-b border-transparent focus:border-neutral-300 min-w-[90px] flex-1"
                        placeholder="Shipping fee name"
                      />
                      <span className="text-neutral-400">&middot;</span>
                      <div className="flex items-center gap-1">
                        <span className="text-neutral-500">₹</span>
                        <input
                          type="number"
                          min={0}
                          value={fee.amount}
                          onChange={(e) => {
                            const amount = Math.max(0, Number(e.target.value) || 0);
                            setShippingModalFees((prev) =>
                              prev.map((f, fIdx) => (fIdx === idx ? { ...f, amount } : f))
                            );
                          }}
                          className="w-20 font-mono text-neutral-900 outline-none border-b border-transparent focus:border-neutral-300"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setShippingModalFees((prev) => prev.filter((_, fIdx) => fIdx !== idx))
                      }
                      className="text-neutral-400 hover:text-red-600 cursor-pointer p-1"
                      title="Remove shipping fee"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  </div>
                ))
              )}

              {addingNewShippingFee ? (
                <div className="p-3 rounded-xl border border-neutral-200 bg-neutral-50 space-y-2.5 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newFeeName}
                      onChange={(e) => setNewFeeName(e.target.value)}
                      placeholder="Fee name (e.g. Fast Express)"
                      className="px-3 py-2 rounded-lg border border-neutral-300 bg-white outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newFeeAmount}
                      onChange={(e) => setNewFeeAmount(e.target.value)}
                      placeholder="Price (₹)"
                      className="px-3 py-2 rounded-lg border border-neutral-300 bg-white outline-none font-mono"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingNewShippingFee(false)}
                      className="px-3 py-1 rounded-lg border border-neutral-300 bg-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShippingModalFees((prev) => [
                          ...prev,
                          {
                            id: `fee_${Date.now()}`,
                            name: newFeeName.trim() || "Custom shipping",
                            amount: Math.max(0, Number(newFeeAmount) || 0),
                          },
                        ]);
                        setNewFeeName("");
                        setNewFeeAmount("0");
                        setAddingNewShippingFee(false);
                      }}
                      className="px-3 py-1 rounded-lg bg-black text-white font-semibold cursor-pointer"
                    >
                      Add fee
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAddingNewShippingFee(true)}
                  className="text-xs font-semibold text-blue-600 hover:underline pt-1 cursor-pointer"
                >
                  Add shipping fee
                </button>
              )}
            </div>

            <div className="px-6 py-4 flex items-center justify-end gap-2.5 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setShowShippingModal(false)}
                className="px-4 py-1.5 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftShippingFees(shippingModalFees);
                  setShowShippingModal(false);
                }}
                className="px-4 py-1.5 rounded-full bg-neutral-900 hover:bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================== SUB-MODAL 2: ADD CUSTOM ITEM ====================== */}
      {showCustomItemModal && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden text-neutral-900">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">Add custom item</h3>
              <button
                type="button"
                onClick={() => setShowCustomItemModal(false)}
                className="text-neutral-500 hover:text-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">Item name</label>
                <input
                  type="text"
                  value={customItemTitle}
                  onChange={(e) => setCustomItemTitle(e.target.value)}
                  placeholder="e.g., Extra 2M LED Strip Extension"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 outline-none focus:border-black"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-1">
                  <label className="block font-semibold text-neutral-700 mb-1">Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={customItemPrice}
                    onChange={(e) => setCustomItemPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block font-semibold text-neutral-700 mb-1">Quantity</label>
                  <input
                    type="number"
                    min={1}
                    value={customItemQty}
                    onChange={(e) => setCustomItemQty(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block font-semibold text-neutral-700 mb-1">Variant</label>
                  <input
                    type="text"
                    value={customItemVariant}
                    onChange={(e) => setCustomItemVariant(e.target.value)}
                    placeholder="Custom"
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                  />
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-neutral-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomItemModal(false)}
                className="px-4 py-1.5 rounded-full border border-neutral-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!customItemTitle.trim()) return;
                  const newItem: OrderItem = {
                    id: `custom_${Date.now()}`,
                    productId: "custom",
                    title: customItemTitle.trim(),
                    variantId: "custom",
                    variantName: customItemVariant.trim() || "Custom item",
                    isCustom: true,
                    price: Math.max(0, Number(customItemPrice) || 0),
                    quantity: Math.max(1, Number(customItemQty) || 1),
                    image: "/logo.png",
                  };
                  setDraftItems((prev) => [...prev, newItem]);
                  setCustomItemTitle("");
                  setCustomItemVariant("");
                  setCustomItemPrice("0");
                  setCustomItemQty("1");
                  setShowCustomItemModal(false);
                }}
                className="px-4 py-1.5 rounded-full bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Add item
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================== SUB-MODAL 3: + PRODUCT PICKER ====================== */}
      {showProductPicker && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden text-neutral-900 max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">Add products</h3>
              <button
                type="button"
                onClick={() => setShowProductPicker(false)}
                className="text-neutral-500 hover:text-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 border-b border-neutral-100">
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search products or variants..."
                className="w-full px-3 py-2 rounded-xl border border-neutral-300 text-xs outline-none focus:border-black"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-neutral-200 p-2">
              {filteredCatalogProducts.map((product) => {
                const variants =
                  product.variants && product.variants.length > 0
                    ? product.variants
                    : [
                        {
                          id: `${product.id}_default`,
                          name: "Standard",
                          priceInINR: product.basePriceInINR,
                          compareAtPriceInINR: product.compareAtPriceInINR,
                        },
                      ];
                return (
                  <div key={product.id} className="p-3 space-y-2 text-xs">
                    <div className="flex items-center gap-3">
                      <img
                        src={product.images?.[0] || "/logo.png"}
                        alt={product.title}
                        className="w-10 h-10 rounded-lg object-cover border border-neutral-200"
                      />
                      <span className="font-bold text-neutral-900">{product.title}</span>
                    </div>
                    <div className="pl-12 space-y-1.5">
                      {variants.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between px-3 py-2 rounded-lg bg-neutral-50 border border-neutral-200"
                        >
                          <div>
                            <span className="font-medium text-neutral-800">{v.name}</span>
                            {v.sku && (
                              <span className="ml-2 font-mono text-[10px] text-neutral-500">
                                {v.sku}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-semibold text-neutral-900">
                              {formatINR(v.priceInINR)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDraftItems((prev) => {
                                  const existingIdx = prev.findIndex(
                                    (it) =>
                                      it.productId === product.id && it.variantId === v.id
                                  );
                                  if (existingIdx >= 0) {
                                    return prev.map((it, idx) =>
                                      idx === existingIdx
                                        ? { ...it, quantity: it.quantity + 1 }
                                        : it
                                    );
                                  }
                                  return [
                                    ...prev,
                                    {
                                      id: `${product.id}_${v.id}_${Date.now()}`,
                                      productId: product.id,
                                      title: product.title,
                                      variantId: v.id,
                                      variantName: v.name,
                                      sku: v.sku,
                                      price: v.priceInINR,
                                      compareAtPrice: v.compareAtPriceInINR,
                                      image: product.images?.[0] || "/logo.png",
                                      quantity: 1,
                                    },
                                  ];
                                });
                                setShowProductPicker(false);
                              }}
                              className="px-2.5 py-1 rounded-md bg-black text-white font-semibold text-[11px] cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ====================== SUB-MODAL 4: ADD CUSTOM DISCOUNT ====================== */}
      {showDiscountModal && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden text-neutral-900">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
              <h3 className="text-sm font-bold">Add custom discount</h3>
              <button
                type="button"
                onClick={() => setShowDiscountModal(false)}
                className="text-neutral-500 hover:text-black cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Discount type
                  </label>
                  <select
                    value={discountType}
                    onChange={(e) =>
                      setDiscountType(e.target.value as "fixed" | "percent")
                    }
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 bg-white"
                  >
                    <option value="fixed">Fixed amount (₹)</option>
                    <option value="percent">Percentage (%)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    Discount value
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={discountValueInput}
                    onChange={(e) => setDiscountValueInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-neutral-300 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-neutral-700 mb-1">
                  Reason / Discount label
                </label>
                <input
                  type="text"
                  value={discountLabelInput}
                  onChange={(e) => setDiscountLabelInput(e.target.value)}
                  placeholder="e.g., VIP10 or Price adjustment"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-neutral-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftDiscount(0);
                  setDraftDiscountCode("");
                  setShowDiscountModal(false);
                }}
                className="px-3.5 py-1.5 rounded-full border border-neutral-300 text-xs font-semibold text-red-600 cursor-pointer"
              >
                Remove discount
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(0, Number(discountValueInput) || 0);
                  const computed =
                    discountType === "percent"
                      ? Math.round((draftSubtotal * Math.min(100, val)) / 100)
                      : val;
                  setDraftDiscount(Math.min(draftSubtotal, computed));
                  setDraftDiscountCode(discountLabelInput.trim() || "Custom discount");
                  setShowDiscountModal(false);
                }}
                className="px-4 py-1.5 rounded-full bg-black text-white text-xs font-semibold cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================== SUB-MODAL 5: VIEW / RESEND EMAIL IN CHROME ====================== */}
      {activeEmailModal && (
        <div className="fixed inset-0 z-[70] bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden flex flex-col max-h-[90vh] text-neutral-900">
            {/* Modal Header */}
            <div className="px-6 py-4 flex items-center justify-between border-b border-neutral-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  {activeEmailModal.title}
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  To: {activeEmailModal.to} &bull; From: LIGHTINMOTION &lt;orders@lightinmotionofficial.com&gt;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEmailModal(null)}
                className="w-8 h-8 rounded-full border border-neutral-200 hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Inner Preview Frame Card matching Screenshot */}
            <div className="flex-1 overflow-hidden p-4 sm:p-5 bg-[#f7f7f8] flex flex-col">
              <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs flex flex-col flex-1 overflow-hidden">
                <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-white">
                  <span className="text-xs font-semibold text-neutral-900">
                    Subject: {activeEmailModal.subject}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      activeEmailModal.status === "Delivered"
                        ? "bg-emerald-100 text-emerald-800"
                        : activeEmailModal.status === "Failed"
                          ? "bg-red-100 text-red-700"
                          : "bg-sky-100 text-sky-800"
                    }`}
                  >
                    {activeEmailModal.status === "Delivered"
                      ? "✓ Delivered"
                      : activeEmailModal.status === "Failed"
                        ? "✕ Failed"
                        : "Ready to send"}
                  </span>
                </div>

                {activeEmailModal.error && (
                  <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-[11px] text-red-700">
                    {activeEmailModal.error}
                  </div>
                )}

                <div className="flex-1 overflow-y-auto bg-white">
                  {isLoadingEmailModal || !activeEmailModal.html ? (
                    <div className="p-10 text-center text-xs text-neutral-500">
                      Loading email preview...
                    </div>
                  ) : (
                    <iframe
                      ref={emailPreviewFrameRef}
                      title={activeEmailModal.subject}
                      srcDoc={activeEmailModal.html}
                      sandbox="allow-same-origin"
                      className="w-full h-[520px] border-0 bg-white"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-neutral-200 bg-white flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const win = emailPreviewFrameRef.current?.contentWindow;
                  if (win) {
                    win.focus();
                    win.print();
                  } else {
                    window.print();
                  }
                }}
                className="px-4 py-1.5 rounded-full border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-800 cursor-pointer"
              >
                Print email
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSendOrResendEmail(activeEmailModal.kind)}
                className="px-4 py-1.5 rounded-full bg-neutral-900 hover:bg-black text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSaving
                  ? "Sending..."
                  : activeEmailModal.status === "Ready"
                    ? "Send email"
                    : "Resend email"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
