"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { StoreOrder } from "@/lib/data/orders-store";
import type { LiveSessionStats } from "@/lib/data/live-sessions-store";
import { computeCombinedMetrics, computeRangeAnalyticsMetrics, formatINR } from "@/lib/data/historical-analytics";
import { DetailedProduct, PRODUCT_CATALOG } from "@/lib/data/product-catalog";
import { GrowthView } from "./components/GrowthView";
import { TopMarketingChannelsCard } from "./components/TopMarketingChannelsCard";
import { AnalyticsDateRangePicker, type AnalyticsPresetId } from "./components/AnalyticsDateRangePicker";
import { LiveView } from "./components/LiveView";
import { SettingsModal } from "./components/SettingsModal";
import { ProductEditorModal } from "./components/ProductEditorModal";
import { OrderDetailModal } from "./components/OrderDetailModal";
import { SetupGuideManager } from "./components/SetupGuideManager";
import { InquiriesManager } from "./components/InquiriesManager";
import { ReviewsManager } from "./components/ReviewsManager";
import { ADMIN_BASE_PATH } from "@/lib/config/admin-route";
import { saveMediaToDB } from "@/lib/utils/media-db";
import {
  broadcastCatalogUpdate,
  ensureCloudMediaUrl,
  fetchSyncedCatalog,
  getBaseUniqueProducts,
  removeProductEverywhere,
  resolveClientCanonicalId,
  subscribeCatalogUpdates,
  syncLocalCatalogToCloud,
} from "@/lib/utils/catalog-sync";

type AdminTab =
  | "home"
  | "orders"
  | "drafts"
  | "abandoned"
  | "products"
  | "customers"
  | "growth"
  | "analytics"
  | "content"
  | "setup-guides"
  | "inquiries"
  | "reviews"
  | "markets"
  | "live-view"
  | "discounts";

function KpiSparkline({ active }: { active: boolean }) {
  return (
    <svg className="w-12 h-5 shrink-0" viewBox="0 0 64 24" fill="none">
      <path
        d={
          active
            ? "M2 18 C12 18, 18 6, 26 6 C34 6, 38 15, 48 15 C54 15, 58 10, 62 12"
            : "M2 16 L62 16"
        }
        stroke={active ? "#38bdf8" : "#cbd5e1"}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeDasharray={active ? undefined : "2 3"}
      />
    </svg>
  );
}

export default function ShopifyAdminDashboard() {
  // Admin Authentication State (Server-verified HttpOnly cookie session)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      localStorage.removeItem("lim_admin_auth_v1");
    } catch {}
    fetch("/api/admin/auth", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (active && data?.authenticated === true) {
          setIsAuthenticated(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSigningIn) return;
    setIsSigningIn(true);
    setLoginError(null);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setIsAuthenticated(true);
        setLoginPassword("");
      } else {
        setLoginError(
          data?.error || "Invalid credentials. Access restricted to authorized admin only."
        );
      }
    } catch {
      setLoginError("Unable to reach authentication server. Please try again.");
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {}
    try {
      localStorage.removeItem("lim_admin_auth_v1");
    } catch {}
    setIsAuthenticated(false);
    setOrders([]);
    setDiscounts([]);
    setLiveStats(null);
    setSyncStatus(null);
    setSelectedOrder(null);
    setLoginEmail("");
    setLoginPassword("");
  };

  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [liveStats, setLiveStats] = useState<LiveSessionStats | null>(null);
  const [analyticsPreset, setAnalyticsPreset] = useState<AnalyticsPresetId>("all");
  const [analyticsStartDate, setAnalyticsStartDate] = useState<string>("");
  const [analyticsEndDate, setAnalyticsEndDate] = useState<string>("");
  const [filteredLiveStats, setFilteredLiveStats] = useState<LiveSessionStats | null>(null);
  const [isLoadingAnalyticsRange, setIsLoadingAnalyticsRange] = useState<boolean>(false);
  const analyticsRangeRef = React.useRef<{ preset: AnalyticsPresetId; start: string; end: string }>({
    preset: "all",
    start: "",
    end: "",
  });
  analyticsRangeRef.current = {
    preset: analyticsPreset,
    start: analyticsStartDate,
    end: analyticsEndDate,
  };
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [isCancellingOrders, setIsCancellingOrders] = useState(false);
  const [isSyncingShiprocket, setIsSyncingShiprocket] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<StoreOrder | null>(null);
  const [syncStatus, setSyncStatus] = useState<{
    databaseConnected: boolean;
    databaseProvider: string;
    databaseError?: string;
    activeEnvKey?: string;
    activeDbHost?: string;
    checkedTargets?: Array<{ envKey: string; host: string; ok: boolean; error?: string }>;
    mediaStorageConfigured: boolean;
    mediaProvider: string;
  } | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Dynamic products list for Products Tab (synced across API, localStorage, and IndexedDB)
  const [catalogProducts, setCatalogProducts] = useState<DetailedProduct[]>(() =>
    getBaseUniqueProducts()
  );
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  const [isSyncingAllMedia, setIsSyncingAllMedia] = useState(false);
  const [pendingInquiriesCount, setPendingInquiriesCount] = useState<number>(0);
  const [totalReviewsCount, setTotalReviewsCount] = useState<number>(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetch("/api/contact", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.inquiries)) {
          setPendingInquiriesCount(
            d.inquiries.filter((it: { status?: string }) => (it.status || "pending") === "pending").length
          );
        }
      })
      .catch(() => {});

    fetch("/api/reviews", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.success && Array.isArray(d.allReviews)) {
          setTotalReviewsCount(d.allReviews.length);
        }
      })
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let mounted = true;
    const syncAdmin = async (force = false) => {
      const { products } = await fetchSyncedCatalog(force);
      if (mounted) {
        setCatalogProducts(products);
        setCatalogLoaded(true);
      }
    };

    const initCatalog = async () => {
      // Load authoritative cloud catalog immediately without flashing stale defaults first
      await syncAdmin(true);
      try {
        const res = await syncLocalCatalogToCloud();
        if (mounted && res.syncedCount > 0) {
          setSaveToast(`Synced ${res.syncedCount} existing product upload(s) to live store!`);
          setTimeout(() => setSaveToast(null), 5000);
          await syncAdmin(true);
        }
      } catch {}
    };

    initCatalog();
    fetch("/api/sync-status", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (mounted && d?.success) {
          setSyncStatus(d);
        }
      })
      .catch(() => {});

    const unsubscribe = subscribeCatalogUpdates(() => {
      syncAdmin();
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [isAuthenticated]);

  // Settings & Product Editor Modals State
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<DetailedProduct | null>(null);
  const [isCreatingProduct, setIsCreatingProduct] = useState(false);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<"all" | "unfulfilled" | "paid" | "cod" | "fulfilled" | "cancelled">("all");
  const [dateRange, setDateRange] = useState("Last 90 days");

  // Tracking update modal inside order drawer
  const [isUpdatingTracking, setIsUpdatingTracking] = useState(false);
  const [trackingCarrier, setTrackingCarrier] = useState("BlueDart Express");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [isPushingShiprocket, setIsPushingShiprocket] = useState(false);
  const [shiprocketMessage, setShiprocketMessage] = useState<string | null>(null);
  const [isPushingVelocity, setIsPushingVelocity] = useState(false);
  const [velocityMessage, setVelocityMessage] = useState<string | null>(null);

  // Discounts Management State
  const [discounts, setDiscounts] = useState<any[]>([]);
  const [isCreatingDiscount, setIsCreatingDiscount] = useState(false);
  const [discountMethod, setDiscountMethod] = useState<"code" | "automatic">("code");
  const [newDiscountCode, setNewDiscountCode] = useState("");
  const [newDiscountType, setNewDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [newDiscountValue, setNewDiscountValue] = useState<string>("10");
  const [newDiscountDesc, setNewDiscountDesc] = useState("");
  const [newDiscountMin, setNewDiscountMin] = useState<string>("0");
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [isSavingDiscount, setIsSavingDiscount] = useState(false);

  // Fetch live site session counts from Neon Postgres
  const fetchLiveStats = async () => {
    try {
      const res = await fetch("/api/analytics/session", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && data.stats) {
        setLiveStats(data.stats);
      }
    } catch {}
  };

  const fetchFilteredLiveStats = async (start: string, end: string, showSpinner = false) => {
    if (!start || !end) {
      setFilteredLiveStats(null);
      return;
    }
    if (showSpinner) setIsLoadingAnalyticsRange(true);
    try {
      const qs = new URLSearchParams({ start, end }).toString();
      const res = await fetch(`/api/analytics/session?${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (data?.success && data.stats) {
        setFilteredLiveStats(data.stats);
      }
    } catch {}
    finally {
      if (showSpinner) setIsLoadingAnalyticsRange(false);
    }
  };

  // Fetch orders from server (auto-syncs live Shiprocket status when requested)
  const fetchOrders = async (syncShiprocket = true, forceSync = false) => {
    try {
      // Clear legacy mock cached orders
      try {
        localStorage.removeItem("lim_persisted_orders_v1");
      } catch {}

      const query = syncShiprocket
        ? `?sync=1${forceSync ? "&force=1" : ""}`
        : "";
      const res = await fetch(`/api/order${query}`, { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        setSelectedOrder((prev) =>
          prev ? data.orders.find((o: StoreOrder) => o.id === prev.id) || prev : null
        );
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.error("Error fetching orders:", err);
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Fetch discounts strictly from server cloud store (never re-seed deleted codes from localStorage)
  const fetchDiscounts = async () => {
    try {
      const res = await fetch("/api/discounts", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.discounts)) {
        setDiscounts(data.discounts);
        try {
          if (data.discounts.length === 0) {
            localStorage.removeItem("lim_persisted_discounts_v1");
          } else {
            localStorage.setItem("lim_persisted_discounts_v1", JSON.stringify(data.discounts));
          }
        } catch {}
      }
    } catch (err) {
      console.error("Error fetching discounts:", err);
    }
  };

  // Generate random readable discount code matching Shopify
  const handleGenerateRandomCode = () => {
    const prefixes = ["LIGHT", "SYNC", "GLOW", "NEON", "MOTION", "SAVE", "DEAL"];
    const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
    const val = newDiscountValue ? parseInt(newDiscountValue) || 15 : 15;
    const randomSuffix = Math.floor(10 + Math.random() * 90);
    setNewDiscountCode(`${prefix}${val}_${randomSuffix}`);
  };

  // Handle Save Discount
  const handleCreateDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiscountCode.trim()) {
      setDiscountError("Please enter or generate a discount code.");
      return;
    }
    const val = parseFloat(newDiscountValue);
    if (isNaN(val) || val <= 0) {
      setDiscountError("Please enter a valid discount value greater than 0.");
      return;
    }
    if (newDiscountType === "percentage" && val > 100) {
      setDiscountError("Percentage discount cannot exceed 100%.");
      return;
    }

    setDiscountError(null);
    setIsSavingDiscount(true);
    try {
      const res = await fetch("/api/discounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newDiscountCode.trim().toUpperCase(),
          type: newDiscountType,
          value: val,
          description: newDiscountDesc.trim() || undefined,
          minSubtotal: parseFloat(newDiscountMin) || 0,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setIsCreatingDiscount(false);
        setNewDiscountCode("");
        setNewDiscountDesc("");
        setNewDiscountValue("10");
        setNewDiscountMin("0");
        const updatedDiscounts = [data.discount, ...discounts];
        setDiscounts(updatedDiscounts);
        try {
          localStorage.setItem("lim_persisted_discounts_v1", JSON.stringify(updatedDiscounts));
        } catch {}
        fetchDiscounts();
      } else {
        setDiscountError(data.error || "Failed to create discount.");
      }
    } catch {
      setDiscountError("Network error while creating discount.");
    } finally {
      setIsSavingDiscount(false);
    }
  };

  // Handle Delete Discount
  const handleDeleteDiscount = async (id: string) => {
    if (!confirm("Are you sure you want to delete this discount coupon?")) return;
    try {
      await fetch(`/api/discounts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      const updated = discounts.filter((d) => d.id !== id);
      setDiscounts(updated);
      try {
        localStorage.setItem("lim_persisted_discounts_v1", JSON.stringify(updated));
      } catch {}
      fetchDiscounts();
    } catch (err) {
      console.error("Failed to delete discount:", err);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    fetchOrders(true, false);
    fetchLiveStats();
    fetchDiscounts();
    // Poll every 20 seconds for incoming live orders, Shiprocket updates & live website visits
    const interval = setInterval(() => {
      fetchOrders(true, false);
      fetchLiveStats();
      const { preset, start, end } = analyticsRangeRef.current;
      if (preset !== "all" && start && end) {
        fetchFilteredLiveStats(start, end, false);
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (analyticsPreset === "all" || !analyticsStartDate || !analyticsEndDate) {
      setFilteredLiveStats(null);
      return;
    }
    fetchFilteredLiveStats(analyticsStartDate, analyticsEndDate, true);
  }, [isAuthenticated, analyticsPreset, analyticsStartDate, analyticsEndDate]);

  const isOrderCancelled = (o: StoreOrder) =>
    Boolean(o.cancelled || o.fulfillment?.status === "Cancelled");

  const activeOrders = useMemo(
    () => orders.filter((o) => !isOrderCancelled(o)),
    [orders]
  );

  const combinedMetrics = useMemo(
    () => computeCombinedMetrics(orders, liveStats),
    [orders, liveStats]
  );

  const rangeAnalytics = useMemo(
    () =>
      computeRangeAnalyticsMetrics({
        orders,
        allTimeLiveStats: liveStats,
        rangeLiveStats: analyticsPreset === "all" ? liveStats : filteredLiveStats,
        startDate: analyticsPreset === "all" ? undefined : analyticsStartDate,
        endDate: analyticsPreset === "all" ? undefined : analyticsEndDate,
      }),
    [orders, liveStats, filteredLiveStats, analyticsPreset, analyticsStartDate, analyticsEndDate]
  );

  // Calculate Metrics combining 3M imported Shopify data with live non-cancelled orders
  const metrics = useMemo(() => {
    const unfulfilledCount = activeOrders.filter((o) => o.fulfillment.status === "Unfulfilled").length;
    const pendingPaymentCount = activeOrders.filter((o) => o.payment.status === "Pending").length;
    const paidCount = activeOrders.filter((o) => o.payment.status === "Paid").length;
    const fulfilledCount = activeOrders.filter(
      (o) =>
        o.fulfillment.status === "Fulfilled" ||
        o.fulfillment.status === "In Transit" ||
        o.fulfillment.status === "Delivered" ||
        o.deliveryStatus === "Delivered" ||
        o.deliveryStatus === "In transit"
    ).length;

    return {
      totalSales: combinedMetrics.totalSales,
      grossSales: combinedMetrics.totalSales,
      discounts: 0,
      salesReversals: 0,
      netSales: combinedMetrics.totalSales,
      shippingCharges: 0,
      totalOrdersCount: combinedMetrics.totalOrdersCount,
      fulfilledCount,
      unfulfilledCount,
      pendingPaymentCount,
      paidCount,
      avgOrderValue: combinedMetrics.avgOrderValue,
      sessions: combinedMetrics.sessionsFormatted,
      conversionRate: combinedMetrics.conversionRate,
    };
  }, [activeOrders, combinedMetrics]);

  // Dynamic Regional Sales Calculation strictly from active (non-cancelled) orders
  const regionalSales = useMemo(() => {
    if (activeOrders.length === 0) return [];
    const stateMap = new Map<string, { orders: number; revenue: number }>();
    activeOrders.forEach((o) => {
      const st = o.delivery.state || "Other";
      const existing = stateMap.get(st) || { orders: 0, revenue: 0 };
      stateMap.set(st, { orders: existing.orders + 1, revenue: existing.revenue + o.total });
    });
    return Array.from(stateMap.entries())
      .map(([state, data]) => ({
        state,
        ...data,
        share: metrics.totalSales > 0 ? Math.round((data.revenue / metrics.totalSales) * 100) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [activeOrders, metrics.totalSales]);

  // Dynamic Top Selling Products strictly from active orders
  const topSellingProducts = useMemo(() => {
    if (activeOrders.length === 0) return [];
    const prodMap = new Map<string, { title: string; units: number; revenue: number }>();
    activeOrders.forEach((o) => {
      o.items.forEach((it) => {
        const existing = prodMap.get(it.title) || { title: it.title, units: 0, revenue: 0 };
        prodMap.set(it.title, {
          title: it.title,
          units: existing.units + it.quantity,
          revenue: existing.revenue + it.price * it.quantity,
        });
      });
    });
    return Array.from(prodMap.values()).sort((a, b) => b.revenue - a.revenue);
  }, [activeOrders]);

  // Unique Customers List
  const customersList = useMemo(() => {
    const map = new Map<string, {
      name: string;
      email: string;
      phone: string;
      city: string;
      state: string;
      ordersCount: number;
      totalSpent: number;
      lastOrderDate: string;
    }>();

    activeOrders.forEach((o) => {
      const key = o.customer.email || o.customer.phone;
      if (!key) return;

      if (!map.has(key)) {
        map.set(key, {
          name: `${o.customer.firstName} ${o.customer.lastName}`.trim(),
          email: o.customer.email,
          phone: o.customer.phone,
          city: o.delivery.city,
          state: o.delivery.state,
          ordersCount: 1,
          totalSpent: o.total,
          lastOrderDate: o.createdAt,
        });
      } else {
        const existing = map.get(key)!;
        existing.ordersCount += 1;
        existing.totalSpent += o.total;
        if (new Date(o.createdAt) > new Date(existing.lastOrderDate)) {
          existing.lastOrderDate = o.createdAt;
        }
      }
    });

    return Array.from(map.values());
  }, [activeOrders]);

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const cancelled = isOrderCancelled(order);
      // Status filter
      if (orderStatusFilter === "unfulfilled" && (cancelled || order.fulfillment.status !== "Unfulfilled")) return false;
      if (orderStatusFilter === "fulfilled" && (cancelled || (order.fulfillment.status !== "Fulfilled" && order.fulfillment.status !== "Delivered"))) return false;
      if (orderStatusFilter === "paid" && (cancelled || order.payment.status !== "Paid")) return false;
      if (orderStatusFilter === "cod" && (cancelled || order.payment.method !== "cod")) return false;
      if (orderStatusFilter === "cancelled" && !cancelled) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const customerName = `${order.customer.firstName} ${order.customer.lastName}`.toLowerCase();
        const match =
          order.id.toLowerCase().includes(q) ||
          order.orderNumber.toString().includes(q) ||
          customerName.includes(q) ||
          order.customer.email.toLowerCase().includes(q) ||
          order.customer.phone.includes(q) ||
          order.delivery.city.toLowerCase().includes(q) ||
          order.delivery.state.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [orders, orderStatusFilter, searchQuery]);

  // Handle Order Status Updates
  const handleUpdateOrderStatus = async (orderId: string, updates: { fulfillmentStatus?: string; paymentStatus?: string; trackingNumber?: string; carrier?: string }) => {
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, ...updates }),
      });
      const data = await res.json();
      if (data.success && data.order) {
        setOrders((prev) => {
          const updated = prev.map((o) => (o.id === orderId ? data.order : o));
          try {
            localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(updated));
          } catch {}
          return updated;
        });
        if (selectedOrder?.id === orderId) {
          setSelectedOrder(data.order);
        }
        setIsUpdatingTracking(false);
      }
    } catch (err) {
      console.error("Failed to update order:", err);
    }
  };

  // Push Order Directly to Shiprocket Logistics API
  const handlePushToShiprocket = async (orderId: string) => {
    setIsPushingShiprocket(true);
    setShiprocketMessage(null);
    try {
      const res = await fetch("/api/shiprocket/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await res.json();
      if (data.success) {
        const okMsg = `✓ Successfully pushed to Shiprocket! Shipment ID: ${data.shiprocket?.shipmentId}`;
        setShiprocketMessage(okMsg);
        setSaveToast(okMsg);
        setTimeout(() => setSaveToast(null), 4500);
        if (data.order) {
          setOrders((prev) => {
            const updated = prev.map((o) => (o.id === orderId ? data.order : o));
            try {
              localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(updated));
            } catch {}
            return updated;
          });
          setSelectedOrder(data.order);
        }
      } else {
        const errMsg = `⚠️ ${data.error || "Failed to create Shiprocket order."}`;
        setShiprocketMessage(errMsg);
        setSaveToast(errMsg);
        setTimeout(() => setSaveToast(null), 6000);
      }
    } catch {
      const errMsg = "⚠️ Network error communicating with Shiprocket API.";
      setShiprocketMessage(errMsg);
      setSaveToast(errMsg);
      setTimeout(() => setSaveToast(null), 5000);
    } finally {
      setIsPushingShiprocket(false);
    }
  };

  // Push Order Directly to Velocity Shipping API
  const handlePushToVelocity = async (orderId: string, forceRepush = false) => {
    setIsPushingVelocity(true);
    setVelocityMessage(null);
    try {
      const res = await fetch("/api/velocity/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, forceRepush }),
      });
      const data = await res.json();
      if (data.success) {
        const okMsg = `✓ Successfully pushed to Velocity! Order ID: ${data.velocity?.orderId || data.velocity?.shipmentId}`;
        setVelocityMessage(okMsg);
        setSaveToast(okMsg);
        setTimeout(() => setSaveToast(null), 4500);
        if (data.order) {
          setOrders((prev) => {
            const updated = prev.map((o) => (o.id === orderId ? data.order : o));
            try {
              localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(updated));
            } catch {}
            return updated;
          });
          setSelectedOrder(data.order);
        }
      } else {
        const errMsg = `⚠️ ${data.error || "Failed to create Velocity order."}`;
        setVelocityMessage(errMsg);
        setSaveToast(errMsg);
        setTimeout(() => setSaveToast(null), 6000);
      }
    } catch {
      const errMsg = "⚠️ Network error communicating with Velocity API.";
      setVelocityMessage(errMsg);
      setSaveToast(errMsg);
      setTimeout(() => setSaveToast(null), 5000);
    } finally {
      setIsPushingVelocity(false);
    }
  };

  // Push selected orders (or any missing active orders) directly to Velocity
  const handleBulkPushToVelocity = async () => {
    const selectedActive = orders.filter(
      (o) =>
        selectedOrderIds.includes(o.id) &&
        !o.cancelled &&
        o.fulfillment.status !== "Cancelled"
    );
    const missingActive = orders.filter(
      (o) =>
        !o.cancelled &&
        o.fulfillment.status !== "Cancelled" &&
        !o.velocityOrderId
    );
    const targets = selectedActive.length > 0 ? selectedActive : missingActive;
    if (targets.length === 0) {
      setSaveToast("All active orders already have a Velocity Order ID.");
      setTimeout(() => setSaveToast(null), 3000);
      return;
    }

    setIsPushingVelocity(true);
    setMoreActionsOpen(false);
    let okCount = 0;
    let firstErr: string | null = null;
    try {
      for (const ord of targets) {
        const res = await fetch("/api/velocity/create-order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: ord.id,
            forceRepush: Boolean(ord.velocityOrderId),
          }),
        });
        const data = await res.json().catch(() => null);
        if (data?.success && data.order) {
          okCount += 1;
          setOrders((prev) => {
            const updated = prev.map((o) => (o.id === ord.id ? data.order : o));
            try {
              localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(updated));
            } catch {}
            return updated;
          });
          if (selectedOrder?.id === ord.id) {
            setSelectedOrder(data.order);
          }
        } else if (!firstErr) {
          firstErr = data?.error || `Failed on #${ord.orderNumber}`;
        }
      }

      if (okCount > 0) {
        setSaveToast(
          `✓ Pushed ${okCount}/${targets.length} order${targets.length === 1 ? "" : "s"} to Velocity${firstErr ? ` (${firstErr})` : ""}.`
        );
      } else {
        setSaveToast(`⚠️ ${firstErr || "Could not push to Velocity."}`);
      }
      setTimeout(() => setSaveToast(null), 5000);
    } catch {
      setSaveToast("⚠️ Network error pushing orders to Velocity.");
      setTimeout(() => setSaveToast(null), 4000);
    } finally {
      setIsPushingVelocity(false);
    }
  };

  // Cancel selected order(s) and exclude them from Total Orders & Total Revenue
  const handleCancelOrders = async (targetIds: string[]) => {
    const cleanIds = Array.from(new Set(targetIds)).filter(Boolean);
    if (cleanIds.length === 0) return;

    const confirmText =
      cleanIds.length === 1
        ? "Cancel this selected order? Its amount and count will be removed from Total Orders and Total Revenue."
        : `Cancel ${cleanIds.length} selected orders? Their amounts and counts will be removed from Total Orders and Total Revenue.`;
    if (!confirm(confirmText)) return;

    setIsCancellingOrders(true);
    setMoreActionsOpen(false);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", orderIds: cleanIds }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        setSelectedOrderIds([]);
        if (selectedOrder && cleanIds.includes(selectedOrder.id)) {
          const updatedSelected = data.orders.find((o: StoreOrder) => o.id === selectedOrder.id) || null;
          setSelectedOrder(updatedSelected);
        }
        setSaveToast(
          `Cancelled ${cleanIds.length} order(s), sent cancellation email${
            data.cancellationEmailsSent === 1 ? "" : "s"
          }, and removed from totals.`
        );
        setTimeout(() => setSaveToast(null), 4000);
      } else {
        alert(data?.error || "Failed to cancel order(s).");
      }
    } catch {
      alert("Network error while cancelling order(s).");
    } finally {
      setIsCancellingOrders(false);
    }
  };

  // Re-add / restore cancelled order(s) live, resend confirmation & tracking emails, and push to Velocity + Shiprocket
  const handleRestoreOrders = async (targetIds: string[]) => {
    const cancelledTargets = orders
      .filter(
        (o) =>
          targetIds.includes(o.id) &&
          (Boolean(o.cancelled) || o.fulfillment.status === "Cancelled")
      )
      .map((o) => o.id);

    if (cancelledTargets.length === 0) {
      alert("Select at least one cancelled order to re-add.");
      return;
    }

    const confirmText =
      cancelledTargets.length === 1
        ? "Re-add this cancelled order live? It will restore order totals, re-send confirmation/tracking emails, and publish live to Velocity & Shiprocket."
        : `Re-add ${cancelledTargets.length} cancelled orders live? They will restore order totals, re-send confirmation/tracking emails, and publish live to Velocity & Shiprocket.`;
    if (!confirm(confirmText)) return;

    setIsCancellingOrders(true);
    setMoreActionsOpen(false);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", orderIds: cancelledTargets }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        try {
          localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(data.orders));
        } catch {}
        setSelectedOrderIds([]);
        if (selectedOrder && cancelledTargets.includes(selectedOrder.id)) {
          const updatedSelected =
            data.orders.find((o: StoreOrder) => o.id === selectedOrder.id) || null;
          setSelectedOrder(updatedSelected);
        }
        const velOkCount = Array.isArray(data.velocityResults)
          ? data.velocityResults.filter((v: any) => v.success).length
          : 0;
        const velErr = Array.isArray(data.velocityResults)
          ? data.velocityResults.find((v: any) => !v.success && v.error)?.error
          : undefined;
        setSaveToast(
          velErr && velOkCount === 0
            ? `Re-added ${data.restoredCount} order(s) live & resent email • Velocity: ${velErr}`
            : `Re-added ${data.restoredCount} order(s) live • Emails sent (${data.confirmationEmailsSent || 0}) • Velocity synced (${velOkCount})`
        );
        setTimeout(() => setSaveToast(null), 5500);
      } else {
        alert(data?.error || "Failed to re-add cancelled order(s).");
      }
    } catch {
      alert("Network error while re-adding cancelled order(s).");
    } finally {
      setIsCancellingOrders(false);
    }
  };

  // Permanently delete selected order(s) from the Orders list & database
  const handleDeleteOrders = async (targetIds: string[]) => {
    const cleanIds = Array.from(new Set(targetIds)).filter(Boolean);
    if (cleanIds.length === 0) return;

    const confirmText =
      cleanIds.length === 1
        ? "Permanently delete this selected order from the list? This cannot be undone."
        : `Permanently delete ${cleanIds.length} selected orders from the list? This cannot be undone.`;
    if (!confirm(confirmText)) return;

    setIsCancellingOrders(true);
    setMoreActionsOpen(false);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", orderIds: cleanIds }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        try {
          localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(data.orders));
        } catch {}
        setSelectedOrderIds([]);
        if (selectedOrder && cleanIds.includes(selectedOrder.id)) {
          setSelectedOrder(null);
        }
        setSaveToast(`Deleted ${cleanIds.length} order(s) permanently.`);
        setTimeout(() => setSaveToast(null), 3500);
      } else {
        alert(data?.error || "Failed to delete order(s).");
      }
    } catch {
      alert("Network error while deleting order(s).");
    } finally {
      setIsCancellingOrders(false);
    }
  };

  // Sync live Shiprocket & Velocity status for active orders
  const handleSyncShiprocketStatus = async () => {
    setIsSyncingShiprocket(true);
    setMoreActionsOpen(false);
    try {
      const res = await fetch("/api/order", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "syncLogistics" }),
      });
      const data = await res.json();
      if (data?.success && Array.isArray(data.orders)) {
        setOrders(data.orders);
        setSaveToast("Synced live shipping status from Shiprocket & Velocity.");
        setTimeout(() => setSaveToast(null), 3000);
      }
    } catch {
      alert("Failed to sync shipping status.");
    } finally {
      setIsSyncingShiprocket(false);
    }
  };

  // Export Orders as CSV
  const handleExportCSV = () => {
    if (orders.length === 0) return;
    const headers = ["Order ID", "Order Number", "Date", "Customer Name", "Email", "Phone", "Address", "City", "State", "PIN Code", "Payment Method", "Payment Status", "Fulfillment Status", "Total (INR)"];
    const rows = orders.map((o) => [
      o.id,
      `#${o.orderNumber}`,
      new Date(o.createdAt).toLocaleDateString("en-IN"),
      `"${o.customer.firstName} ${o.customer.lastName}"`,
      o.customer.email,
      o.customer.phone,
      `"${o.delivery.address}"`,
      o.delivery.city,
      o.delivery.state,
      o.delivery.pinCode,
      o.payment.method.toUpperCase(),
      o.payment.status,
      o.fulfillment.status,
      o.total,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `lightinmotion_orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 1. Loading splash while verifying session
  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#111] flex flex-col items-center justify-center p-4 selection:bg-neutral-800">
        <div className="relative w-14 h-14 rounded-2xl bg-black border border-white/15 overflow-hidden flex items-center justify-center shadow-lg animate-pulse mb-3">
          <Image src="/admin-logo.png" alt="LightInMotion" fill className="object-cover" priority />
        </div>
        <p className="text-xs text-neutral-400 font-mono tracking-wide">Verifying admin session...</p>
      </div>
    );
  }

  // 2. Gated Admin Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#0e0e0e] text-white flex flex-col items-center justify-center p-4 selection:bg-neutral-800">
        <div className="w-full max-w-md bg-[#181818] border border-white/10 rounded-2xl p-8 shadow-2xl space-y-6">
          <div className="text-center space-y-2.5">
            <div className="relative w-16 h-16 mx-auto rounded-2xl bg-black border border-white/15 overflow-hidden flex items-center justify-center shadow-xl">
              <Image src="/admin-logo.png" alt="LightInMotion Logo" fill className="object-cover" priority />
            </div>
            <h1 className="text-xl font-bold uppercase tracking-wider text-white">LIGHTINMOTION</h1>
            <p className="text-xs text-neutral-400">Admin Control Center</p>
          </div>

          <form onSubmit={handleLoginSubmit} autoComplete="off" className="space-y-4">
            {/* Hidden dummy fields to prevent browser autofill from touching real inputs */}
            <input type="text" name="fake_username_trap" style={{ display: "none" }} tabIndex={-1} autoComplete="username" />
            <input type="password" name="fake_password_trap" style={{ display: "none" }} tabIndex={-1} autoComplete="current-password" />

            {loginError && (
              <div className="p-3 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200">
                {loginError}
              </div>
            )}

            {/* Anti-autofill trap for browser credential managers */}
            <input
              type="text"
              name="prevent_autofill_email"
              tabIndex={-1}
              autoComplete="off"
              style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1 }}
            />
            <input
              type="password"
              name="prevent_autofill_pwd"
              tabIndex={-1}
              autoComplete="off"
              style={{ position: 'absolute', opacity: 0, height: 0, width: 0, zIndex: -1 }}
            />

            <div>
              <label className="block text-xs font-semibold text-neutral-300 uppercase tracking-wider mb-1.5">
                Admin Email
              </label>
              <input
                type="text"
                inputMode="email"
                id="lim-admin-usr"
                name="lim_admin_user_field"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="Enter email address"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                readOnly
                onFocus={(e) => e.target.removeAttribute('readonly')}
                onClick={(e) => (e.target as HTMLInputElement).removeAttribute('readonly')}
                data-lpignore="true"
                data-form-type="other"
                className="w-full bg-[#222] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-500 outline-none focus:border-white/40 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-[11px] text-neutral-400 hover:text-white cursor-pointer"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              <input
                type={showPassword ? "text" : "password"}
                id="lim-admin-pwd"
                name="lim_admin_pwd_field"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="new-password"
                readOnly
                onFocus={(e) => e.target.removeAttribute('readonly')}
                onClick={(e) => (e.target as HTMLInputElement).removeAttribute('readonly')}
                data-lpignore="true"
                data-form-type="other"
                className="w-full bg-[#222] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-500 outline-none focus:border-white/40 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={isSigningIn}
              className="w-full bg-white hover:bg-neutral-200 text-black font-bold py-3 px-4 rounded-xl text-sm transition-colors cursor-pointer mt-2 disabled:opacity-60"
            >
              {isSigningIn ? "Verifying..." : "Sign In to Dashboard"}
            </button>
          </form>

          <div className="text-center pt-2 border-t border-white/5">
            <Link href="/" className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors">
              ← Return to Storefront
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen bg-[#1a1a1a] text-[#202223] font-sans antialiased overflow-hidden">
      {/* 0. Top Shopify Global Dark Header Bar matching exact reference */}
      <header className="h-12 bg-[#1a1a1a] px-4 flex items-center justify-between shrink-0 select-none">
        {/* Left Brand Mark */}
        <Link href={ADMIN_BASE_PATH} className="flex items-center gap-2.5">
          <div className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/15 bg-black shrink-0 shadow-xs">
            <Image src="/admin-logo.png" alt="LIGHTINMOTION Logo" fill className="object-cover" priority />
          </div>
          <span className="text-[12px] font-semibold text-white tracking-wide hidden sm:inline">
            LIGHTINMOTION
          </span>
        </Link>

        {/* Center Search Input Pill */}
        <div className="flex-1 max-w-[540px] mx-4">
          <div className="relative flex items-center bg-[#303030] border border-[#424242] rounded-lg px-2.5 py-1 focus-within:border-[#666]">
            <svg className="w-3.5 h-3.5 text-[#a3a3a3] mr-2 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8" strokeWidth={2} />
              <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth={2} />
            </svg>
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent text-[#e3e3e3] placeholder-[#a3a3a3] text-[12px] outline-none"
            />
            <span className="text-[10px] text-[#a3a3a3] bg-[#242424] border border-[#3d3d3d] px-1.5 py-0.5 rounded font-mono shrink-0 ml-2">
              Ctrl K
            </span>
          </div>
        </div>

        {/* Right Cloud Sync & Quick Store Indicator */}
        <div className="flex items-center gap-2.5 text-[11px]">
          <div
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              syncStatus?.databaseConnected
                ? "bg-emerald-950/50 border-emerald-500/30 text-emerald-300"
                : "bg-amber-950/50 border-amber-500/30 text-amber-300"
            }`}
            title={
              syncStatus?.databaseConnected
                ? `Cloud DB (${syncStatus.databaseProvider}) active across Mobile & PC`
                : syncStatus?.databaseError || "Cloud DB not connected"
            }
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                syncStatus?.databaseConnected ? "bg-emerald-400" : "bg-amber-400"
              }`}
            />
            <span className="font-medium">
              {syncStatus?.databaseConnected ? "Cloud Sync Live" : "Local Sync Only"}
            </span>
          </div>

          <Link
            href="/"
            target="_blank"
            className="text-[11px] font-medium text-[#d4d4d4] hover:text-white px-2.5 py-1 rounded-md bg-[#2a2a2a] border border-[#3d3d3d] transition-colors"
          >
            Store ↗
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            className="text-[11px] font-medium text-[#a3a3a3] hover:text-red-300 px-2 py-1 rounded-md hover:bg-white/5 transition-colors cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Main Split Shell */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* 1. Left Shopify Sidebar matching exact text, colors & spacing */}
        <aside className="w-[228px] bg-[#1a1a1a] text-[#b5b5b5] flex flex-col shrink-0 select-none overflow-y-auto px-2.5 pb-3 pt-1">
          <nav className="flex-1 space-y-0.5 text-[12.5px] font-medium">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "home"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span>Home</span>
            </button>

            <div>
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                  activeTab === "orders"
                    ? "bg-[#303030] text-white font-semibold"
                    : "text-[#e3e3e3] hover:bg-[#262626]"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                  </svg>
                  <span>Orders</span>
                </div>
                <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-[#3a3a3a] text-[#e3e3e3] font-medium">
                  {activeOrders.length}
                </span>
              </button>

              <div className="ml-6 mt-0.5 space-y-0.5 text-[12px] text-[#9e9e9e]">
                <button
                  type="button"
                  onClick={() => setActiveTab("drafts")}
                  className={`w-full text-left px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    activeTab === "drafts" ? "bg-[#303030] text-white" : "hover:text-white"
                  }`}
                >
                  Drafts
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("abandoned")}
                  className={`w-full text-left px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                    activeTab === "abandoned" ? "bg-[#303030] text-white" : "hover:text-white"
                  }`}
                >
                  Abandoned checkouts
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("products")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "products"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
              </svg>
              <span>Products</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("customers")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "customers"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span>Customers</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("growth")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "growth"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 9.5L9.5 14.5M9.5 9.5h5v5" />
              </svg>
              <span>Growth</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("discounts")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "discounts"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
              </svg>
              <span>Discounts</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("content")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "content"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <circle cx="8.5" cy="10.5" r="1.5" />
                <path d="M21 15l-5-5L5 19" />
              </svg>
              <span>Content</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("setup-guides")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "setup-guides"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
              <span>Setup Guides</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("inquiries")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "inquiries"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span>Inquiries</span>
              </div>
              {pendingInquiriesCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-amber-500/20 text-amber-300 font-semibold">
                  {pendingInquiriesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("reviews")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "reviews"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z" />
                </svg>
                <span>Reviews</span>
              </div>
              {totalReviewsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-[#2c2c2c] text-[#d4d4d4] font-semibold">
                  {totalReviewsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("markets")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "markets"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <path d="M3 12h18M12 3a13 13 0 014 9 13 13 0 01-4 9 13 13 0 01-4-9 13 13 0 014-9z" />
              </svg>
              <span>Markets</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "analytics"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
              <span>Analytics</span>
            </button>

            {/* Sales channels section */}
            <div className="pt-4 pb-1 px-2.5 text-[11px] font-semibold text-[#8a8a8a] flex items-center justify-between">
              <span>Sales channels</span>
              <span>›</span>
            </div>

            <Link
              href="/store"
              target="_blank"
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[#e3e3e3] hover:bg-[#262626] transition-colors"
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 9l1-4h16l1 4M4 9v10a1 1 0 001 1h14a1 1 0 001-1V9M9 20v-6h6v6" />
              </svg>
              <span>Online Store</span>
            </Link>

            <button
              type="button"
              onClick={() => setActiveTab("live-view")}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left ${
                activeTab === "live-view"
                  ? "bg-[#303030] text-white font-semibold"
                  : "text-[#e3e3e3] hover:bg-[#262626]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0 ml-1 mr-1" />
                <span>Live View</span>
              </div>
              <span className="px-1.5 py-0.2 rounded-full text-[11px] bg-emerald-500/20 text-emerald-300 font-semibold">
                {liveStats?.activeVisitorsNow ?? 0}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("live-view")}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer text-left text-[#e3e3e3] hover:bg-[#262626]"
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="9" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <span>Agentic</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("live-view")}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[#e3e3e3] hover:bg-[#262626] transition-colors cursor-pointer text-left"
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M8 12h8" />
              </svg>
              <span>Point of Sale</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("orders")}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[#e3e3e3] hover:bg-[#262626] transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8m-8 4h5m-7 5l-3 3V5a2 2 0 012-2h14a2 2 0 012 2v12a2 2 0 01-2 2H6z" />
                </svg>
                <span>Inbox</span>
              </div>
              <span className="w-1.5 h-1.5 rounded-full bg-white/70" />
            </button>

            {/* Apps section */}
            <div className="pt-4 pb-1 px-2.5 text-[11px] font-semibold text-[#8a8a8a] flex items-center justify-between">
              <span>Apps</span>
              <span>›</span>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[#e3e3e3] hover:bg-[#262626] transition-colors cursor-pointer text-left"
            >
              <svg className="w-4 h-4 text-[#b5b5b5] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="8" />
                <path d="M12 8v8m-4-4h8" />
              </svg>
              <span>ChatGPT</span>
            </button>
          </nav>

          {/* Bottom Settings & Store Badge matching reference */}
          <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 text-[12.5px] font-medium rounded-lg hover:bg-[#262626] text-[#e3e3e3] transition-colors cursor-pointer text-left"
            >
              <svg className="w-4 h-4 text-[#b5b5b5]" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="3" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>Settings</span>
            </button>

            <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-[#232323] border border-white/5">
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded bg-[#44c057] text-[#111] font-extrabold text-[10px] flex items-center justify-center">
                  L
                </span>
                <span className="text-[11px] font-bold text-white tracking-wide">LIGHTINMOTION</span>
              </div>
              <span className="w-2 h-2 rounded-full bg-red-500" title="Live Admin" />
            </div>
          </div>
        </aside>

        {/* 2. Main Content Canvas (Rounded Shopify Polaris White/Light Panel) */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#f1f1f1] rounded-tl-[16px] overflow-y-auto relative pb-20">
          {saveToast && (
            <div className="sticky top-3 z-40 mx-auto mt-3 px-4 py-2 rounded-full bg-[#303030] text-white text-xs font-medium shadow-lg flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>{saveToast}</span>
            </div>
          )}

          {syncStatus && !syncStatus.databaseConnected && (
            <div className="mx-4 sm:mx-6 mt-4 bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shadow-2xs">
              <div>
                <strong className="font-semibold">Cloud Database Quota / Connection Alert:</strong>{" "}
                Vercel tested{" "}
                <span className="font-mono bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">
                  {syncStatus.activeEnvKey || "DATABASE_URL"}
                  {syncStatus.activeDbHost ? ` (${syncStatus.activeDbHost})` : ""}
                </span>{" "}
                and got:{" "}
                <span className="font-mono bg-amber-100 px-1.5 py-0.5 rounded text-[11px]">
                  {syncStatus.databaseError || "DATABASE_URL not active"}
                </span>
                . Make sure the Neon project matching that host has quota available (or remove stale Vercel env vars and click Redeploy in Vercel).
              </div>
            </div>
          )}

        {/* Tab 1: Home View (Overview & Shopify Welcome) */}
        {activeTab === "home" && (
          <div className="p-6 sm:p-8 max-w-6xl mx-auto w-full space-y-8 animate-in fade-in duration-200">
            {/* Greeting from Screenshot */}
            <div className="text-center pt-4 pb-2 space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-neutral-900 tracking-tight">
                Hey there!
              </h1>
              <p className="text-lg text-neutral-600 font-medium">
                Let&apos;s continue growing your business.
              </p>
            </div>

            {/* Shopify Sidekick Prompt Box from Screenshot */}
            <div className="max-w-2xl mx-auto bg-white rounded-2xl border border-neutral-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-neutral-400">
                <span className="font-medium text-neutral-500">Work with Sidekick</span>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-[11px] cursor-pointer hover:text-black">
                    🕒 Recents
                  </span>
                  <span>+</span>
                  <span>🎙️</span>
                  <span>✨</span>
                </div>
              </div>
              <input
                type="text"
                placeholder="Ask Sidekick to summarize yesterday's orders, draft email, or analyze top selling lighting kits..."
                className="w-full text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 outline-none bg-transparent"
              />
            </div>

            {/* Quick Action Chips from Screenshot */}
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("unfulfilled");
                }}
                className="bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 text-xs font-semibold px-4 py-2 rounded-full shadow-2xs flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>Fulfill orders</span>
                <span className="bg-neutral-200 text-neutral-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {metrics.unfulfilledCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab("orders");
                  setOrderStatusFilter("cod");
                }}
                className="bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 text-xs font-semibold px-4 py-2 rounded-full shadow-2xs flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>Capture payments (COD)</span>
                <span className="bg-neutral-200 text-neutral-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {metrics.pendingPaymentCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("customers")}
                className="bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 text-xs font-semibold px-4 py-2 rounded-full shadow-2xs flex items-center gap-2 cursor-pointer transition-all"
              >
                <span>Customer Directory</span>
                <span className="bg-neutral-200 text-neutral-800 px-2 py-0.5 rounded-full text-[10px] font-bold">
                  {customersList.length}
                </span>
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="bg-white hover:bg-neutral-50 border border-neutral-300 text-neutral-800 text-xs font-semibold px-4 py-2 rounded-full shadow-2xs flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <span>📥 Export Orders CSV</span>
              </button>
            </div>

            {/* Imported 3-Month Shopify Storefront Summary Strip */}
            <div className="bg-white p-4 sm:p-5 rounded-xl border border-neutral-200 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 flex-1">
                <div>
                  <span className="text-xs font-medium text-neutral-500 block">Sessions</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-lg font-bold text-black">{combinedMetrics.sessionsFormatted}</span>
                    <KpiSparkline active />
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {combinedMetrics.activeVisitorsNow} live • +{combinedMetrics.liveTrackedSessions} tracked visits
                  </span>
                </div>
                <div>
                  <span className="text-xs font-medium text-neutral-500 block">Total sales</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-lg font-bold text-black">{combinedMetrics.totalSalesCompact}</span>
                    <KpiSparkline active />
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium text-neutral-500 block">Orders</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-lg font-bold text-black">{combinedMetrics.totalOrdersCount}</span>
                    <KpiSparkline active />
                  </div>
                </div>
                <div>
                  <span className="text-xs font-medium text-neutral-500 block">Conversion rate</span>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-lg font-bold text-black">{combinedMetrics.conversionRate}</span>
                    <KpiSparkline active />
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-600 shrink-0 self-start sm:self-center">
                {combinedMetrics.periodLabel}
              </span>
            </div>

            {/* Metric Cards Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-xs font-medium text-neutral-500">Total Revenue</span>
                <div className="text-2xl font-black text-black mt-1">₹{formatINR(metrics.totalSales)}</div>
                <span className="text-[11px] text-neutral-500 font-medium">{combinedMetrics.periodLabel} + live orders</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-xs font-medium text-neutral-500">Total Orders</span>
                <div className="text-2xl font-black text-black mt-1">{metrics.totalOrdersCount}</div>
                <span className="text-[11px] text-neutral-500 font-medium">Placed by customers</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-xs font-medium text-neutral-500">Average Order Value</span>
                <div className="text-2xl font-black text-black mt-1">₹{metrics.avgOrderValue.toLocaleString("en-IN")}</div>
                <span className="text-[11px] text-neutral-500 font-medium">Average checkout value</span>
              </div>
              <div className="bg-white p-5 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-xs font-medium text-neutral-500">Online Store Conversion</span>
                <div className="text-2xl font-black text-black mt-1">{metrics.conversionRate}</div>
                <span className="text-[11px] text-neutral-500 font-medium">Store conversion rate</span>
              </div>
            </div>

            {/* Recent Orders Card */}
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden">
              <div className="p-4 px-6 border-b border-neutral-200 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-black">Recent Orders</h3>
                  <p className="text-xs text-neutral-500">Live order stream synced with checkout</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("orders")}
                  className="text-xs font-bold text-[#005bd3] hover:underline cursor-pointer"
                >
                  View all orders →
                </button>
              </div>

              <div className="divide-y divide-neutral-100">
                {orders.length === 0 ? (
                  <div className="p-10 text-center text-neutral-400 text-xs">
                    No customer orders placed yet. Orders placed on your store will appear here in real time.
                  </div>
                ) : (
                  orders.slice(0, 5).map((order) => {
                    const cancelled = isOrderCancelled(order);
                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrder(order)}
                        className="p-4 px-6 flex items-center justify-between hover:bg-neutral-50 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <span className="font-bold text-xs text-black">#{order.orderNumber}</span>
                          <div>
                            <h4 className="text-xs font-semibold text-neutral-900">
                              {order.customer.firstName} {order.customer.lastName}
                            </h4>
                            <span className="text-[11px] text-neutral-500">
                              {order.delivery.city}, {order.delivery.state} • {order.items.length} item(s)
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            cancelled
                              ? "bg-red-100 text-red-700"
                              : order.payment.status === "Paid"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                          }`}>
                            {cancelled ? "Cancelled" : order.payment.status}
                          </span>
                          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            cancelled
                              ? "bg-red-50 text-red-700 border border-red-200"
                              : order.fulfillment.status === "Fulfilled" || order.fulfillment.status === "Delivered"
                                ? "bg-neutral-100 text-neutral-800"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}>
                            {order.fulfillment.status}
                          </span>
                          <span className={`text-xs font-black min-w-[70px] text-right ${cancelled ? "line-through text-neutral-400" : "text-black"}`}>
                            ₹{order.total.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Orders View (Exact Shopify Polaris Layout, Text, Colors & Sparklines — Real Store Data Only) */}
        {activeTab === "orders" && (
          <div className="p-5 sm:p-6 space-y-4 max-w-[1440px] mx-auto w-full animate-in fade-in duration-200">
            {/* Header Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-[#303030]" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
                <h1 className="text-[19px] font-semibold text-[#303030] tracking-tight">Orders</h1>
              </div>
              <div className="flex items-center gap-2 relative">
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="bg-white hover:bg-[#fafafa] text-[#303030] font-medium text-[12px] px-3 py-1.5 rounded-lg border border-[#d4d4d4] shadow-2xs cursor-pointer"
                >
                  Export
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMoreActionsOpen((prev) => !prev)}
                    className="bg-[#e3e3e3] hover:bg-[#d8d8d8] text-[#303030] font-medium text-[12px] px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <span>
                      More actions{selectedOrderIds.length > 0 ? ` (${selectedOrderIds.length})` : ""}
                    </span>
                    <span className="text-[10px]">⌄</span>
                  </button>

                  {moreActionsOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-30"
                        onClick={() => setMoreActionsOpen(false)}
                      />
                      <div className="absolute right-0 mt-1.5 w-60 bg-white rounded-xl border border-[#e3e3e3] shadow-xl py-1.5 z-40 text-[12px]">
                        <button
                          type="button"
                          disabled={selectedOrderIds.length === 0 || isCancellingOrders}
                          onClick={() => handleCancelOrders(selectedOrderIds)}
                          className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition-colors ${
                            selectedOrderIds.length === 0
                              ? "text-neutral-400 cursor-not-allowed"
                              : "text-amber-700 hover:bg-amber-50 font-semibold cursor-pointer"
                          }`}
                        >
                          <span>Cancel order</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100/70 text-amber-800 font-medium">
                            {selectedOrderIds.length > 0
                              ? `${selectedOrderIds.length} selected`
                              : "Select order"}
                          </span>
                        </button>
                        {(() => {
                          const cancelledSelectedCount = orders.filter(
                            (o) =>
                              selectedOrderIds.includes(o.id) &&
                              (Boolean(o.cancelled) || o.fulfillment.status === "Cancelled")
                          ).length;
                          return (
                            <button
                              type="button"
                              disabled={cancelledSelectedCount === 0 || isCancellingOrders}
                              onClick={() => handleRestoreOrders(selectedOrderIds)}
                              className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition-colors ${
                                cancelledSelectedCount === 0
                                  ? "text-neutral-400 cursor-not-allowed"
                                  : "text-emerald-700 hover:bg-emerald-50 font-semibold cursor-pointer"
                              }`}
                            >
                              <span>Re-add order live</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100/80 text-emerald-800 font-medium">
                                {cancelledSelectedCount > 0
                                  ? `${cancelledSelectedCount} cancelled`
                                  : "Select cancelled"}
                              </span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          disabled={selectedOrderIds.length === 0 || isCancellingOrders}
                          onClick={() => handleDeleteOrders(selectedOrderIds)}
                          className={`w-full text-left px-3.5 py-2 flex items-center justify-between transition-colors border-b border-neutral-100 ${
                            selectedOrderIds.length === 0
                              ? "text-neutral-400 cursor-not-allowed"
                              : "text-red-600 hover:bg-red-50 font-semibold cursor-pointer"
                          }`}
                        >
                          <span>Delete order</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100/70 text-red-700 font-medium">
                            {selectedOrderIds.length > 0
                              ? `${selectedOrderIds.length} selected`
                              : "Select order"}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isPushingVelocity}
                          onClick={handleBulkPushToVelocity}
                          className="w-full text-left px-3.5 py-2 flex items-center justify-between text-[#0f62fe] hover:bg-blue-50 font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span>⚡ Push to Velocity</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-medium">
                            {selectedOrderIds.length > 0
                              ? `${selectedOrderIds.length} selected`
                              : `${orders.filter((o) => !o.cancelled && o.fulfillment.status !== "Cancelled" && !o.velocityOrderId).length} missing`}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isSyncingShiprocket}
                          onClick={handleSyncShiprocketStatus}
                          className="w-full text-left px-3.5 py-2 text-[#303030] hover:bg-[#f5f5f5] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isSyncingShiprocket
                            ? "Syncing logistics..."
                            : "Sync Shiprocket & Velocity status"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoreActionsOpen(false);
                            fetchOrders(true, true);
                          }}
                          className="w-full text-left px-3.5 py-2 text-[#303030] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
                        >
                          Refresh orders
                        </button>
                      </div>
                    </>
                  )}
                </div>
                <Link
                  href="/store"
                  target="_blank"
                  className="bg-[#303030] hover:bg-[#1a1a1a] text-white font-semibold text-[12px] px-3.5 py-1.5 rounded-lg shadow-xs"
                >
                  Create order
                </Link>
              </div>
            </div>

            {/* Unified 6-KPI Strip Bar matching exact reference (excludes cancelled orders) */}
            <div className="bg-white rounded-xl border border-[#e3e3e3] shadow-2xs flex flex-col lg:flex-row lg:items-stretch divide-y lg:divide-y-0 lg:divide-x divide-[#ebebeb] overflow-hidden">
              <div className="px-4 py-3 flex items-center justify-center shrink-0">
                <select
                  value={dateRange}
                  onChange={(e) => setDateRange(e.target.value)}
                  className="text-[12px] font-medium text-[#303030] bg-transparent outline-none cursor-pointer"
                >
                  <option value="Last 7 days">7 days</option>
                  <option value="Last 30 days">30 days</option>
                  <option value="Last 90 days">90 days</option>
                  <option value="Today">Today</option>
                </select>
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Orders</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">{activeOrders.length}</span>
                    <span className="text-[11px] font-medium text-[#008060]">
                      {activeOrders.length > 0 ? "↗ 100%" : "— 0%"}
                    </span>
                  </div>
                </div>
                <KpiSparkline active={activeOrders.length > 0} />
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Items ordered</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">
                      {activeOrders.reduce((sum, o) => sum + o.items.reduce((s, i) => s + i.quantity, 0), 0)}
                    </span>
                    <span className="text-[11px] font-medium text-[#008060]">
                      {activeOrders.length > 0 ? "↗ 100%" : "— 0%"}
                    </span>
                  </div>
                </div>
                <KpiSparkline active={activeOrders.length > 0} />
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Sales reversals</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">₹0</span>
                    <span className="text-[11px] font-medium text-[#616161]">— 0%</span>
                  </div>
                </div>
                <KpiSparkline active={false} />
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Orders fulfilled</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">
                      {metrics.fulfilledCount}
                    </span>
                    <span className="text-[11px] font-medium text-[#008060]">
                      {activeOrders.length > 0
                        ? `↗ ${Math.round((metrics.fulfilledCount / activeOrders.length) * 100)}%`
                        : "— 0%"}
                    </span>
                  </div>
                </div>
                <KpiSparkline active={metrics.fulfilledCount > 0} />
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Orders delivered</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">
                      {activeOrders.filter((o) => o.fulfillment.status === "Delivered" || o.deliveryStatus === "Delivered").length}
                    </span>
                    <span className="text-[11px] font-medium text-[#008060]">
                      {activeOrders.length > 0
                        ? `↗ ${Math.round((activeOrders.filter((o) => o.fulfillment.status === "Delivered" || o.deliveryStatus === "Delivered").length / activeOrders.length) * 100)}%`
                        : "— 0%"}
                    </span>
                  </div>
                </div>
                <KpiSparkline active={false} />
              </div>

              <div className="flex-1 px-4 py-3 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-medium text-[#616161] block">Order to fulfillment time</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-[14px] font-semibold text-[#303030]">
                      {activeOrders.length > 0 ? "24 hours" : "0 hours"}
                    </span>
                    <span className="text-[11px] font-medium text-[#616161]">— 0%</span>
                  </div>
                </div>
                <KpiSparkline active={false} />
              </div>
            </div>

            {/* Table Card */}
            <div className="bg-white rounded-xl border border-[#e3e3e3] shadow-2xs overflow-hidden">
              {/* Filter Tabs & Search Toolbar */}
              <div className="px-3 py-2 border-b border-[#ebebeb] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto text-[12px] font-medium">
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter("all")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      orderStatusFilter === "all" ? "bg-[#ebebeb] text-[#303030] font-semibold" : "text-[#616161] hover:bg-[#f7f7f7]"
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter("unfulfilled")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      orderStatusFilter === "unfulfilled" ? "bg-[#ebebeb] text-[#303030] font-semibold" : "text-[#616161] hover:bg-[#f7f7f7]"
                    }`}
                  >
                    Unfulfilled
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter("paid")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      orderStatusFilter === "paid" ? "bg-[#ebebeb] text-[#303030] font-semibold" : "text-[#616161] hover:bg-[#f7f7f7]"
                    }`}
                  >
                    Paid
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter("cod")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      orderStatusFilter === "cod" ? "bg-[#ebebeb] text-[#303030] font-semibold" : "text-[#616161] hover:bg-[#f7f7f7]"
                    }`}
                  >
                    Payment pending
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderStatusFilter("cancelled")}
                    className={`px-2.5 py-1 rounded-md cursor-pointer ${
                      orderStatusFilter === "cancelled" ? "bg-[#ebebeb] text-[#303030] font-semibold" : "text-[#616161] hover:bg-[#f7f7f7]"
                    }`}
                  >
                    Cancelled
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <input
                      type="text"
                      placeholder="Search and filter"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full text-[12px] bg-white border border-[#d4d4d4] rounded-lg pl-7 pr-3 py-1 outline-none focus:border-[#303030] text-[#303030]"
                    />
                    <svg className="w-3.5 h-3.5 text-[#616161] absolute left-2 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="11" cy="11" r="8" strokeWidth={2} />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" strokeWidth={2} />
                    </svg>
                  </div>
                </div>
              </div>

              {/* Extended Orders Table matching exact columns */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px] text-[#303030]">
                  <thead className="bg-[#f7f7f7] border-b border-[#ebebeb] text-[#616161] font-medium text-[11.5px]">
                    <tr>
                      <th className="py-2.5 px-3 w-8">
                        <input
                          type="checkbox"
                          className="rounded border-[#c9cccf] cursor-pointer"
                          aria-label="Select all orders"
                          checked={
                            filteredOrders.length > 0 &&
                            filteredOrders.every((o) => selectedOrderIds.includes(o.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedOrderIds(filteredOrders.map((o) => o.id));
                            } else {
                              setSelectedOrderIds([]);
                            }
                          }}
                        />
                      </th>
                      <th className="py-2.5 px-3">Order</th>
                      <th className="py-2.5 px-3">Date ↓</th>
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Fulfill by</th>
                      <th className="py-2.5 px-3">Channel</th>
                      <th className="py-2.5 px-3">Total</th>
                      <th className="py-2.5 px-3">Payment status</th>
                      <th className="py-2.5 px-3">Fulfillment status</th>
                      <th className="py-2.5 px-3">Items</th>
                      <th className="py-2.5 px-3">Delivery status</th>
                      <th className="py-2.5 px-3">Delivery method</th>
                      <th className="py-2.5 px-3">Tags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f1f1]">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={13} className="py-14 text-center text-[#616161]">
                          No orders placed yet. New store orders will appear here automatically.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((order) => {
                        const itemsCount = order.items.reduce((s, i) => s + i.quantity, 0);
                        const cancelled = isOrderCancelled(order);
                        const isPaid = order.payment.status === "Paid";
                        const isFulfilled =
                          !cancelled &&
                          (order.fulfillment.status === "Fulfilled" ||
                            order.fulfillment.status === "In Transit" ||
                            order.fulfillment.status === "Delivered");
                        const delStatus = cancelled
                          ? "Cancelled"
                          : order.deliveryStatus || (isFulfilled ? "Tracking added" : "Not shipped");
                        const isSelected = selectedOrderIds.includes(order.id);

                        return (
                          <tr
                            key={order.id}
                            className={`transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-[#f0f7ff] hover:bg-[#e6f2ff]"
                                : cancelled
                                  ? "bg-red-50/30 hover:bg-red-50/50"
                                  : "hover:bg-[#fafafa]"
                            }`}
                            onClick={() => setSelectedOrder(order)}
                          >
                            <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedOrderIds((prev) =>
                                      prev.includes(order.id) ? prev : [...prev, order.id]
                                    );
                                  } else {
                                    setSelectedOrderIds((prev) => prev.filter((id) => id !== order.id));
                                  }
                                }}
                                className="rounded border-[#c9cccf] cursor-pointer"
                                aria-label={`Select order ${order.orderNumber}`}
                              />
                            </td>
                            <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${cancelled ? "text-neutral-400 line-through" : "text-[#303030]"}`}>
                              #{order.orderNumber}
                            </td>
                            <td className="py-2.5 px-3 text-[#4a4a4a] whitespace-nowrap">
                              {new Date(order.createdAt).toLocaleDateString("en-IN", {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </td>
                            <td className="py-2.5 px-3 text-[#303030] whitespace-nowrap">
                              {order.customer.firstName} {order.customer.lastName}
                            </td>
                            <td className="py-2.5 px-3 text-[#616161] whitespace-nowrap">—</td>
                            <td className="py-2.5 px-3 text-[#4a4a4a] whitespace-nowrap">
                              {order.channel || "Online Store"}
                            </td>
                            <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${cancelled ? "line-through text-neutral-400" : "text-[#303030]"}`}>
                              ₹{order.total.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                  cancelled
                                    ? "bg-red-100 text-red-700"
                                    : isPaid
                                      ? "bg-[#ebebeb] text-[#303030]"
                                      : "bg-[#ffd6a4] text-[#5e3800]"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    cancelled
                                      ? "bg-red-600"
                                      : isPaid
                                        ? "bg-[#303030]"
                                        : "border-[1.5px] border-[#b26b00]"
                                  }`}
                                />
                                {cancelled ? "Cancelled" : isPaid ? "Paid" : "Payment pending"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                  cancelled
                                    ? "bg-red-100 text-red-700"
                                    : isFulfilled
                                      ? "bg-[#ebebeb] text-[#303030]"
                                      : "bg-[#ffea8a] text-[#5e4200]"
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    cancelled
                                      ? "bg-red-600"
                                      : isFulfilled
                                        ? "bg-[#303030]"
                                        : "border-[1.5px] border-[#8a6100]"
                                  }`}
                                />
                                {order.fulfillment.status}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[#4a4a4a] whitespace-nowrap">
                              {itemsCount} {itemsCount === 1 ? "item" : "items"}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                                  delStatus === "Cancelled" || delStatus === "Failed delivery"
                                    ? "bg-[#fecaca] text-[#991b1b]"
                                    : delStatus === "In transit"
                                      ? "bg-[#bae6fd] text-[#075985]"
                                      : delStatus === "Delivered"
                                        ? "bg-emerald-100 text-emerald-800"
                                        : delStatus === "Tracking added"
                                          ? "bg-[#e0e7ff] text-[#3730a3]"
                                          : "bg-[#f3f3f3] text-[#616161]"
                                }`}
                              >
                                {delStatus}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[#4a4a4a] whitespace-nowrap">
                              {order.deliveryMethod || "Normal"}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {order.tags && order.tags.length > 0 ? (
                                <span className="text-[11px] bg-[#ebebeb] px-2 py-0.5 rounded-md text-[#303030]">
                                  {Array.isArray(order.tags) ? order.tags.join(", ") : order.tags}
                                </span>
                              ) : null}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Bottom Pagination Footer */}
              <div className="px-4 py-2.5 border-t border-[#ebebeb] bg-white flex items-center justify-between text-[11.5px] text-[#616161]">
                <div className="inline-flex items-center gap-2 bg-[#f7f7f7] border border-[#e3e3e3] rounded-lg px-2.5 py-1">
                  <span>‹</span>
                  <span className="font-medium text-[#303030]">
                    {filteredOrders.length === 0 ? "0" : `1-${filteredOrders.length}`}
                  </span>
                  <span>›</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Drafts / Abandoned / Content / Markets Clean Views */}
        {(activeTab === "drafts" || activeTab === "abandoned" || activeTab === "content" || activeTab === "markets") && (
          <div className="p-6 max-w-[1440px] mx-auto w-full space-y-4">
            <h1 className="text-[19px] font-semibold text-[#303030] capitalize">{activeTab}</h1>
            <div className="bg-white rounded-xl border border-[#e3e3e3] p-10 text-center text-xs text-[#616161]">
              {activeTab === "content"
                ? "Manage product media, reels, and showcase descriptions inside the Products tab."
                : activeTab === "markets"
                  ? "INR (₹) Primary Storefront active across Desktop & Mobile."
                  : `No ${activeTab} recorded yet.`}
            </div>
          </div>
        )}

        {activeTab === "setup-guides" && (
          <SetupGuideManager products={catalogProducts} />
        )}

        {activeTab === "inquiries" && (
          <InquiriesManager onPendingCountChange={setPendingInquiriesCount} />
        )}

        {activeTab === "reviews" && (
          <ReviewsManager
            products={catalogProducts}
            onCountChange={setTotalReviewsCount}
          />
        )}

        {/* Tab 3: Customers Directory */}
        {activeTab === "customers" && (
          <div className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-black">Customers</h1>
                <p className="text-xs text-neutral-500">All registered buyers and guest checkouts from your store</p>
              </div>
              <span className="text-xs font-bold bg-white border border-neutral-300 px-3 py-1.5 rounded-lg shadow-2xs">
                Total: {customersList.length} Customers
              </span>
            </div>

            <div className="bg-white rounded-xl border border-neutral-200 shadow-2xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-neutral-700">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-semibold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Customer Name</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4 text-center">Orders</th>
                      <th className="py-3 px-4 text-right">Total Spent</th>
                      <th className="py-3 px-4 text-right">Last Order</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {customersList.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-neutral-400">
                          No registered customers yet. Buyers will appear here automatically when orders are placed.
                        </td>
                      </tr>
                    ) : (
                      customersList.map((c, i) => (
                        <tr key={i} className="hover:bg-neutral-50/80 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-black flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-neutral-200 text-neutral-700 flex items-center justify-center font-bold text-xs uppercase">
                              {c.name.charAt(0) || "C"}
                            </div>
                            <span>{c.name}</span>
                          </td>
                          <td className="py-3.5 px-4 text-neutral-600">{c.email}</td>
                          <td className="py-3.5 px-4 text-neutral-600 font-mono">{c.phone}</td>
                          <td className="py-3.5 px-4 text-neutral-600">{c.city}, {c.state}</td>
                          <td className="py-3.5 px-4 text-center font-bold text-black">{c.ordersCount}</td>
                          <td className="py-3.5 px-4 text-right font-black text-black">₹{c.totalSpent.toLocaleString("en-IN")}</td>
                          <td className="py-3.5 px-4 text-right text-neutral-500">
                            {new Date(c.lastOrderDate).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab: Growth View matching Screenshot 2 */}
        {activeTab === "growth" && (
          <GrowthView orders={orders} liveStats={liveStats} />
        )}

        {/* Tab: Live View matching Screenshot 3 */}
        {activeTab === "live-view" && (
          <LiveView orders={activeOrders} liveStats={liveStats} />
        )}
        {/* Tab 4: Analytics View with Live Custom Date Range & Monthly Breakdown */}
        {activeTab === "analytics" && (
          <div className="p-6 sm:p-8 space-y-6 max-w-7xl mx-auto w-full animate-in fade-in duration-200">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-xl font-bold text-black">Analytics Overview</h1>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                </div>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {rangeAnalytics.isAllTime
                    ? `All months combined (${rangeAnalytics.periodLabel}) • Click any custom dates or month below`
                    : `Custom date tracking: ${rangeAnalytics.periodLabel} • Visitors, orders & sales synced live`}
                </p>
              </div>
              <AnalyticsDateRangePicker
                preset={analyticsPreset}
                startDate={analyticsStartDate}
                endDate={analyticsEndDate}
                ordersCount={rangeAnalytics.totalOrdersCount}
                sessionsCount={rangeAnalytics.sessions}
                isLoading={isLoadingAnalyticsRange}
                onChangeRange={({ preset, startDate, endDate }) => {
                  setAnalyticsPreset(preset);
                  setAnalyticsStartDate(startDate);
                  setAnalyticsEndDate(endDate);
                }}
              />
            </div>

            {rangeAnalytics.includesPreAnchorOverlap && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <span>
                  Note: Per-day live visitor tracking started on <strong>Dec 5, 2026</strong>. Dates before Dec 5 only reflect live database entries (switch to <strong>Every Month</strong> for the full Sep 1 – Dec 5 imported totals).
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAnalyticsPreset("all");
                    setAnalyticsStartDate("");
                    setAnalyticsEndDate("");
                  }}
                  className="text-[11px] font-bold text-amber-950 underline shrink-0 cursor-pointer"
                >
                  Show Every Month
                </button>
              </div>
            )}

            {/* Top 6 KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Gross sales</span>
                <div className="text-xl font-black text-black mt-1">₹{formatINR(rangeAnalytics.grossSales)}</div>
                <span className="text-[10px] text-neutral-400 font-medium block mt-0.5">— {rangeAnalytics.periodLabel}</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Returning customer rate</span>
                <div className="text-xl font-black text-black mt-1">{rangeAnalytics.returningCustomerRatePct}%</div>
                <span className="text-[10px] text-neutral-400 font-medium block mt-0.5">Repeat buyers in range</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Orders fulfilled</span>
                <div className="text-xl font-black text-black mt-1">{rangeAnalytics.fulfilledCount}</div>
                <span className="text-[10px] text-neutral-400 font-medium block mt-0.5">
                  {rangeAnalytics.totalOrdersCount > 0 ? `${Math.round((rangeAnalytics.fulfilledCount / rangeAnalytics.totalOrdersCount) * 100)}% fulfilled` : "0% fulfilled"}
                </span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Orders</span>
                <div className="text-xl font-black text-black mt-1">{rangeAnalytics.totalOrdersCount}</div>
                <span className="text-[10px] text-neutral-400 font-medium block mt-0.5">AOV ₹{rangeAnalytics.avgOrderValue.toLocaleString("en-IN")}</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Total sales over time</span>
                <div className="text-xl font-black text-black mt-1">₹{formatINR(rangeAnalytics.totalSales)}</div>
                <span className="text-[10px] text-neutral-400 font-medium block mt-0.5">Net + shipping</span>
              </div>
              <div className="bg-white p-4 rounded-xl border border-neutral-200 shadow-2xs">
                <span className="text-[11px] text-neutral-500 font-medium block">Visitors / Sessions</span>
                <div className="text-xl font-black text-black mt-1">{rangeAnalytics.sessionsFormatted}</div>
                <span className="text-[10px] text-emerald-600 font-bold block mt-0.5">
                  {rangeAnalytics.activeVisitorsNow} live now • {rangeAnalytics.conversionRate} CVR
                </span>
              </div>
            </div>

            {/* Every Month Overview & Daily Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Every Month Breakdown (clickable to filter that month!) */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-black">Every Month Overview</h3>
                    <p className="text-[11px] text-neutral-500">Click any month to inspect its exact visitors, orders & sales</p>
                  </div>
                  {analyticsPreset !== "all" && (
                    <button
                      type="button"
                      onClick={() => {
                        setAnalyticsPreset("all");
                        setAnalyticsStartDate("");
                        setAnalyticsEndDate("");
                      }}
                      className="text-[11px] font-bold text-black hover:underline cursor-pointer"
                    >
                      View all months
                    </button>
                  )}
                </div>
                <div className="divide-y divide-neutral-100">
                  {rangeAnalytics.monthlyRows.map((m) => {
                    const isSelectedMonth =
                      analyticsPreset !== "all" &&
                      analyticsStartDate === m.startDate &&
                      analyticsEndDate === m.endDate;
                    return (
                      <button
                        key={m.monthKey}
                        type="button"
                        onClick={() => {
                          if (m.isImportedBaseline) {
                            setAnalyticsPreset("all");
                            setAnalyticsStartDate("");
                            setAnalyticsEndDate("");
                          } else {
                            setAnalyticsPreset("custom");
                            setAnalyticsStartDate(m.startDate);
                            setAnalyticsEndDate(m.endDate);
                          }
                        }}
                        className={`w-full text-left py-3 px-3 rounded-xl transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer ${
                          isSelectedMonth
                            ? "bg-black text-white"
                            : "hover:bg-neutral-50 text-black"
                        }`}
                      >
                        <div>
                          <span className="text-xs font-bold block">{m.label}</span>
                          <span className={`text-[10.5px] ${isSelectedMonth ? "text-neutral-300" : "text-neutral-500"}`}>
                            {m.sessions.toLocaleString("en-IN")} visitors • {m.ordersCount} orders ({m.conversionRate} CVR)
                          </span>
                        </div>
                        <div className="sm:text-right">
                          <span className="text-sm font-black block">₹{formatINR(m.sales)}</span>
                          <span className={`text-[10px] ${isSelectedMonth ? "text-emerald-300" : "text-emerald-700"} font-semibold`}>
                            {m.fulfilledCount} fulfilled
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Daily Visitors, Orders & Sales Breakdown */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-black">Daily Breakdown ({rangeAnalytics.periodLabel})</h3>
                    <p className="text-[11px] text-neutral-500">Live day-by-day visitors, orders & sales</p>
                  </div>
                  <span className="text-[11px] font-semibold text-neutral-500">
                    {rangeAnalytics.dailyRows.length} day(s)
                  </span>
                </div>
                {rangeAnalytics.dailyRows.length === 0 ? (
                  <div className="py-12 text-center text-neutral-400 text-xs">
                    No daily records found for this date window yet.
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto divide-y divide-neutral-100 pr-1">
                    {rangeAnalytics.dailyRows.map((d) => (
                      <div key={d.date} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-[80px]">
                          <span className="font-bold text-black block">{d.label}</span>
                          <span className="text-[10px] text-neutral-400 font-mono">{d.date}</span>
                        </div>
                        <div className="flex-1 flex items-center gap-4 text-[11px] text-neutral-600">
                          <span><strong className="text-black">{d.sessions.toLocaleString("en-IN")}</strong> visitors</span>
                          <span><strong className="text-black">{d.ordersCount}</strong> orders</span>
                          <span className="hidden sm:inline text-emerald-700 font-semibold">{d.conversionRate}</span>
                        </div>
                        <span className="font-black text-black shrink-0">₹{formatINR(d.sales)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sales Breakdown Table & Sales Channel Donut */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Sales Breakdown Table */}
              <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-black">Total sales breakdown</h3>
                  <span className="text-xs text-neutral-500 font-mono">INR ₹</span>
                </div>
                <div className="divide-y divide-neutral-100 text-xs">
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Gross sales</span>
                    <span className="font-bold text-black">₹{formatINR(rangeAnalytics.grossSales)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Discounts</span>
                    <span className="font-bold text-neutral-700">-₹{formatINR(rangeAnalytics.discounts)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Sales reversals (cancelled orders)</span>
                    <span className="font-bold text-neutral-700">₹{formatINR(rangeAnalytics.salesReversals)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Net sales</span>
                    <span className="font-bold text-black">₹{formatINR(rangeAnalytics.netSales)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Shipping charges</span>
                    <span className="font-bold text-black">₹{formatINR(rangeAnalytics.shippingCharges)}</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Return fees</span>
                    <span className="font-bold text-neutral-400">₹0.00</span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span className="text-neutral-600 font-medium">Taxes</span>
                    <span className="font-bold text-neutral-400">₹0.00</span>
                  </div>
                  <div className="flex items-center justify-between py-3 border-t-2 border-neutral-300 text-sm">
                    <span className="font-black text-black">Total sales</span>
                    <span className="font-black text-black text-base">₹{formatINR(rangeAnalytics.totalSales)}</span>
                  </div>
                </div>
              </div>

              {/* Sales by Channel */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-black">Total sales by sales channel</h3>
                <div className="flex flex-col items-center justify-center py-6">
                  <div className="relative w-36 h-36 rounded-full border-[10px] border-[#1687FF] flex items-center justify-center shadow-inner">
                    <div className="text-center">
                      <span className="text-lg font-black text-black block">{rangeAnalytics.totalSalesCompact}</span>
                      <span className="text-[10px] text-neutral-500 font-medium block">Online Store</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 text-xs pt-2 border-t border-neutral-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#1687FF]" />
                      <span className="font-medium text-neutral-700">Online Store</span>
                    </div>
                    <span className="font-bold text-black">₹{formatINR(rangeAnalytics.totalSales)} — {rangeAnalytics.totalSales > 0 ? "100%" : "0%"}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Conversion Funnel & Sessions by Traffic Source */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Online Store Conversion Funnel */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-black">Conversion rate breakdown</h3>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    {rangeAnalytics.conversionRate}
                  </span>
                </div>
                <div className="space-y-4 text-xs">
                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-neutral-700">1. Total sessions</span>
                      <span className="text-black font-bold">{rangeAnalytics.sessions.toLocaleString("en-IN")} sessions (100%)</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full bg-neutral-800 rounded-full" style={{ width: rangeAnalytics.sessions > 0 ? "100%" : "0%" }} />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-neutral-700">2. Marketing &amp; Organic traffic</span>
                      <span className="text-black font-bold">{(rangeAnalytics.instagram.sessions + rangeAnalytics.direct.sessions).toLocaleString("en-IN")} sessions</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-neutral-700 rounded-full"
                        style={{
                          width: rangeAnalytics.sessions > 0
                            ? `${Math.min(100, Math.round(((rangeAnalytics.instagram.sessions + rangeAnalytics.direct.sessions) / rangeAnalytics.sessions) * 100))}%`
                            : "0%",
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between font-semibold mb-1">
                      <span className="text-neutral-700">3. Sessions converted (Purchased)</span>
                      <span className="text-emerald-700 font-bold">{rangeAnalytics.totalOrdersCount} orders ({rangeAnalytics.conversionRate})</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full"
                        style={{
                          width: rangeAnalytics.sessions > 0
                            ? `${Math.min(100, Math.max(rangeAnalytics.totalOrdersCount > 0 ? 4 : 0, Math.round((rangeAnalytics.totalOrdersCount / rangeAnalytics.sessions) * 100)))}%`
                            : "0%",
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Sessions by Referrer / Traffic Type */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-black">Sessions by Social Referrer</h3>
                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 border border-neutral-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-pink-600 font-bold text-sm">📸</span>
                      <div>
                        <span className="font-bold text-black block">Instagram</span>
                        <span className="text-neutral-500 text-[11px]">
                          {rangeAnalytics.instagram.sessions.toLocaleString("en-IN")} sessions • {rangeAnalytics.instagram.ordersCount} orders ({rangeAnalytics.instagram.conversionRate})
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-black">₹{formatINR(rangeAnalytics.instagram.sales)}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 border border-neutral-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-neutral-600 font-bold text-sm">🏪</span>
                      <div>
                        <span className="font-bold text-black block">Direct</span>
                        <span className="text-neutral-500 text-[11px]">
                          {rangeAnalytics.direct.sessions.toLocaleString("en-IN")} sessions • {rangeAnalytics.direct.ordersCount} orders ({rangeAnalytics.direct.conversionRate})
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-black">₹{formatINR(rangeAnalytics.direct.sales)}</span>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 border border-neutral-100">
                    <div className="flex items-center gap-2.5">
                      <span className="text-blue-600 font-bold text-sm">🌐</span>
                      <div>
                        <span className="font-bold text-black block">Organic / Unknown</span>
                        <span className="text-neutral-500 text-[11px]">
                          {(rangeAnalytics.traffic.organic + rangeAnalytics.traffic.unknown).toLocaleString("en-IN")} sessions • {rangeAnalytics.otherChannel.ordersCount} orders
                        </span>
                      </div>
                    </div>
                    <span className="font-black text-black">₹{formatINR(rangeAnalytics.otherChannel.sales)}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Sales by State Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-black">Top Demand by Region (India)</h3>
                {rangeAnalytics.regionalSales.length === 0 ? (
                  <div className="py-12 text-center text-neutral-400 text-xs">
                    No regional sales data for this date range.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rangeAnalytics.regionalSales.map((item, idx) => (
                      <div key={idx} className="space-y-1 text-xs">
                        <div className="flex justify-between font-semibold">
                          <span className="text-neutral-800">{item.state}</span>
                          <span className="text-black font-bold">₹{item.revenue.toLocaleString("en-IN")} ({item.share}%)</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-neutral-100 overflow-hidden">
                          <div className="h-full bg-black rounded-full" style={{ width: `${item.share}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Selling Products */}
              <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-2xs space-y-4">
                <h3 className="text-sm font-bold text-black">Top Selling Ambient Lighting</h3>
                {rangeAnalytics.topSellingProducts.length === 0 ? (
                  <div className="py-12 text-center text-neutral-400 text-xs">
                    No product sales recorded in this date range.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {rangeAnalytics.topSellingProducts.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-neutral-50 border border-neutral-100 text-xs">
                        <div>
                          <span className="font-bold text-black block">{item.title}</span>
                          <span className="text-neutral-500 text-[11px]">{item.units} units sold</span>
                        </div>
                        <span className="font-black text-black">₹{item.revenue.toLocaleString("en-IN")}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {/* Top Performing Marketing Channels */}
            <TopMarketingChannelsCard
              channels={rangeAnalytics.marketingChannels}
              periodLabel={rangeAnalytics.channelsPeriodLabel}
            />
          </div>
        )}

        {/* Tab 5: Products Catalog View */}
        {activeTab === "products" && (
          <div className="p-5 sm:p-6 space-y-5 max-w-[1440px] mx-auto w-full animate-in fade-in duration-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-[19px] font-semibold text-[#303030] tracking-tight">Products</h1>
                <p className="text-xs text-[#616161]">Manage catalog hardware, photos, videos, variants, and pricing</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isSyncingAllMedia}
                  onClick={async () => {
                    setIsSyncingAllMedia(true);
                    try {
                      const res = await syncLocalCatalogToCloud();
                      const { products } = await fetchSyncedCatalog();
                      setCatalogProducts(products);
                      setSaveToast(
                        res.syncedCount > 0
                          ? `Synced ${res.syncedCount} product(s) & media to live website!`
                          : "All uploaded images & videos are already synced to live website!"
                      );
                    } finally {
                      setIsSyncingAllMedia(false);
                      setTimeout(() => setSaveToast(null), 5000);
                    }
                  }}
                  className="bg-white hover:bg-[#fafafa] text-[#303030] font-medium text-[12px] px-3 py-1.5 rounded-lg border border-[#d4d4d4] shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  {isSyncingAllMedia ? "Syncing Media..." : "Sync All Media Live"}
                </button>
                <Link
                  href="/store"
                  target="_blank"
                  className="bg-white hover:bg-[#fafafa] text-[#303030] font-medium text-[12px] px-3 py-1.5 rounded-lg border border-[#d4d4d4] shadow-2xs"
                >
                  View in Store
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingProduct(true);
                    setEditingProduct({
                      id: "__new__",
                      slug: "new-product",
                      title: "",
                      titleKey: "",
                      headline: "",
                      introduction: "",
                      experienceTitle: "Real-Time Experience",
                      experienceContent: [],
                      keyFeatures: ["Dynamic RGB ambient lighting", "Easy installation"],
                      perfectFor: ["Gaming Setups", "Living Rooms"],
                      specs: [],
                      whatsInTheBox: ["Controller", "Power Adapter", "Manual"],
                      tagline: "Immersive ambient lighting.",
                      category: "LIGHTINMOTION Collection",
                      badge: "NEW ARRIVAL",
                      basePriceInINR: 1999,
                      compareAtPriceInINR: 2499,
                      variants: [
                        {
                          id: `var-${Date.now()}`,
                          name: "Standard Edition",
                          priceInINR: 1999,
                          compareAtPriceInINR: 2499,
                        },
                      ],
                      images: [],
                      shortDescription: "",
                      fullDescription: [],
                      features: [],
                      shippingInfo: [],
                      defaultReviews: [],
                    });
                  }}
                  className="bg-[#303030] hover:bg-[#1a1a1a] text-white font-semibold text-[12px] px-3.5 py-1.5 rounded-lg shadow-xs cursor-pointer"
                >
                  Add product
                </button>
              </div>
            </div>

            {syncStatus && !syncStatus.databaseConnected && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <strong className="font-semibold">Cross-Device Cloud DB Pending:</strong>{" "}
                  Changes currently save locally on this browser because the server cloud database is unreachable ({syncStatus.databaseError || "DATABASE_URL not active"}). Connect an active PostgreSQL/KV URL in Vercel to auto-sync changes to all mobile &amp; desktop devices.
                </div>
              </div>
            )}

            <div className="bg-white rounded-xl border border-[#e3e3e3] shadow-2xs overflow-hidden">
              <div className="divide-y divide-[#f1f1f1]">
                {!catalogLoaded ? (
                  <div className="p-6 text-center text-xs text-[#616161]">
                    Loading cloud catalog...
                  </div>
                ) : (
                  catalogProducts.map((p) => {
                  const cleanImgs = (p.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
                  const primaryMedia = (cleanImgs.length > 0 ? cleanImgs[0] : null) || p.video;
                  const isVideo =
                    primaryMedia?.endsWith(".mp4") ||
                    primaryMedia?.endsWith(".webm") ||
                    primaryMedia?.endsWith(".mov") ||
                    primaryMedia?.startsWith("data:video/") ||
                    primaryMedia?.includes("/video/upload/") ||
                    (cleanImgs.length === 0 && !!p.video);

                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        setIsCreatingProduct(false);
                        setEditingProduct(p);
                      }}
                      className="p-3.5 px-5 flex items-center justify-between hover:bg-[#fafafa] transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="relative w-11 h-11 rounded-lg bg-[#f1f1f1] border border-[#e3e3e3] overflow-hidden shrink-0">
                          {isVideo ? (
                            <video src={primaryMedia} className="w-full h-full object-cover" muted playsInline />
                          ) : (
                            <Image
                              src={primaryMedia || "/logo.png"}
                              alt={p.title}
                              fill
                              unoptimized={Boolean(primaryMedia?.startsWith("data:") || primaryMedia?.startsWith("http") || primaryMedia?.startsWith("/api/"))}
                              className="object-cover"
                            />
                          )}
                        </div>
                        <div>
                          <h4 className="text-[12.5px] font-semibold text-[#303030]">{p.title}</h4>
                          <span className="text-[11px] text-[#616161]">
                            {(p.variants || []).length} variant(s) • Base ₹{p.basePriceInINR}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => {
                            setIsCreatingProduct(false);
                            setEditingProduct(p);
                          }}
                          className="px-3 py-1 rounded-lg border border-[#d4d4d4] hover:bg-[#f1f1f1] text-[12px] font-medium text-[#303030] transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#cdfed4] text-[#0c5132] font-medium">
                          Active
                        </span>
                        <Link
                          href={`/products/${p.slug}`}
                          target="_blank"
                          className="text-[12px] text-[#005bd3] hover:underline font-medium"
                        >
                          Preview ↗
                        </Link>
                      </div>
                    </div>
                  );
                }))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 6: Discounts View */}
        {activeTab === "discounts" && (
          <div className="p-6 sm:p-8 space-y-6 max-w-5xl mx-auto w-full animate-in fade-in duration-200">
            {isCreatingDiscount ? (
              /* Create Discount Form matching user's Shopify reference screenshot */
              <div className="space-y-6">
                {/* Header */}
                <div className="flex items-center justify-between pb-2 border-b border-neutral-200">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCreatingDiscount(false);
                        setDiscountError(null);
                      }}
                      className="text-neutral-500 hover:text-black font-semibold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      ← Back
                    </button>
                    <h1 className="text-xl font-extrabold text-neutral-900">Create discount</h1>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsCreatingDiscount(false)}
                      className="px-3.5 py-1.5 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCreateDiscount}
                      disabled={isSavingDiscount}
                      className="px-4 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-xs font-bold text-white shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      {isSavingDiscount ? "Saving..." : "Save discount"}
                    </button>
                  </div>
                </div>

                {discountError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-semibold animate-in fade-in">
                    {discountError}
                  </div>
                )}

                <div className="space-y-1">
                  <h2 className="text-base font-bold text-neutral-900">Amount off products</h2>
                  <p className="text-xs text-neutral-500">Create a discount code that applies automatically or via code entry at checkout.</p>
                </div>

                {/* 1. Method Card from Screenshot */}
                <div className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4 shadow-2xs">
                  <div>
                    <label className="text-xs font-bold text-neutral-800 block mb-2">Method</label>
                    <div className="inline-flex p-1 bg-neutral-100 rounded-xl gap-1">
                      <button
                        type="button"
                        onClick={() => setDiscountMethod("code")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          discountMethod === "code"
                            ? "bg-white text-black shadow-xs"
                            : "text-neutral-600 hover:text-black"
                        }`}
                      >
                        Discount code
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountMethod("automatic")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          discountMethod === "automatic"
                            ? "bg-white text-black shadow-xs"
                            : "text-neutral-600 hover:text-black"
                        }`}
                      >
                        Automatic discount
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-neutral-800">Discount code</label>
                      <button
                        type="button"
                        onClick={handleGenerateRandomCode}
                        className="text-xs font-semibold text-[#005bd3] hover:underline cursor-pointer"
                      >
                        Generate random code
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="e.g. FESTIVE20, WELCOME10, FLASH15"
                      value={newDiscountCode}
                      onChange={(e) => setNewDiscountCode(e.target.value.toUpperCase().replace(/\s+/g, ""))}
                      className="w-full text-sm font-mono font-bold px-3.5 py-2.5 rounded-xl border border-neutral-300 focus:border-black outline-none text-black bg-neutral-50/50"
                    />
                    <p className="text-[11px] text-neutral-500">
                      Customers must enter this code at checkout to claim the offer.
                    </p>
                  </div>
                </div>

                {/* 2. Discount Value Card from Screenshot */}
                <div className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4 shadow-2xs">
                  <label className="text-xs font-bold text-neutral-800 block">Discount value</label>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label className="text-[11px] font-semibold text-neutral-500 block mb-1">Type</label>
                      <select
                        value={newDiscountType}
                        onChange={(e) => setNewDiscountType(e.target.value as "percentage" | "fixed")}
                        className="w-full text-xs font-semibold px-3 py-2.5 rounded-xl border border-neutral-300 bg-white outline-none cursor-pointer text-black"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed amount (₹)</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-[11px] font-semibold text-neutral-500 block mb-1">
                        {newDiscountType === "percentage" ? "Percentage Off (%)" : "Amount in INR (₹)"}
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="1"
                          max={newDiscountType === "percentage" ? "100" : undefined}
                          value={newDiscountValue}
                          onChange={(e) => setNewDiscountValue(e.target.value)}
                          placeholder={newDiscountType === "percentage" ? "15" : "200"}
                          className="w-full text-sm font-bold px-3.5 py-2.5 rounded-xl border border-neutral-300 focus:border-black outline-none text-black"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-neutral-400">
                          {newDiscountType === "percentage" ? "%" : "₹"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-100">
                    <label className="text-[11px] font-semibold text-neutral-500 block mb-1">
                      Minimum order amount (optional)
                    </label>
                    <div className="relative max-w-xs">
                      <input
                        type="number"
                        min="0"
                        value={newDiscountMin}
                        onChange={(e) => setNewDiscountMin(e.target.value)}
                        placeholder="0 (no minimum)"
                        className="w-full text-xs font-semibold px-3.5 py-2 rounded-xl border border-neutral-300 focus:border-black outline-none text-black"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                        ₹
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-100">
                    <label className="text-[11px] font-semibold text-neutral-500 block mb-1">
                      Description / Note
                    </label>
                    <input
                      type="text"
                      value={newDiscountDesc}
                      onChange={(e) => setNewDiscountDesc(e.target.value)}
                      placeholder="e.g. Special festival coupon for gaming setups"
                      className="w-full text-xs px-3.5 py-2 rounded-xl border border-neutral-300 focus:border-black outline-none text-black"
                    />
                  </div>
                </div>

                {/* Bottom Actions */}
                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreatingDiscount(false)}
                    className="px-4 py-2 rounded-xl border border-neutral-300 text-xs font-bold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateDiscount}
                    disabled={isSavingDiscount}
                    className="px-6 py-2 rounded-xl bg-black hover:bg-neutral-800 text-xs font-bold text-white shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {isSavingDiscount ? "Saving Discount..." : "Save Discount"}
                  </button>
                </div>
              </div>
            ) : (
              /* Discounts List View */
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div>
                    <h1 className="text-xl font-bold text-black">Discount Coupons</h1>
                    <p className="text-xs text-neutral-500">Manage promotional coupons directly linked to your checkout</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingDiscount(true);
                      setNewDiscountCode("");
                      setNewDiscountValue("10");
                      setDiscountError(null);
                    }}
                    className="bg-[#005bd3] hover:bg-[#004bb5] text-white font-bold text-xs px-4 py-2 rounded-lg shadow-2xs flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
                  >
                    <span>+ Create discount</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {discounts.length === 0 ? (
                    <div className="col-span-full py-12 text-center text-neutral-400 text-xs bg-white rounded-2xl border border-neutral-200">
                      No discount codes created yet. Click &quot;+ Create discount&quot; to make your first coupon!
                    </div>
                  ) : (
                    discounts.map((c) => (
                      <div key={c.id} className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-2xs space-y-3 relative group">
                        <div className="flex justify-between items-baseline">
                          <span className="font-mono font-black text-sm text-black bg-neutral-100 px-2.5 py-1 rounded-lg border border-neutral-200 tracking-wider">
                            {c.code}
                          </span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {c.type === "percentage" ? `${c.value}% OFF` : `₹${c.value} OFF`}
                          </span>
                        </div>

                        <p className="text-xs text-neutral-600 line-clamp-2 min-h-[32px]">
                          {c.description || `${c.type === "percentage" ? `${c.value}%` : `₹${c.value}`} off cart`}
                        </p>

                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between text-[11px]">
                          <span className="text-neutral-500 font-medium">
                            Used <strong className="text-black font-bold">{c.usedCount || 0}</strong> times
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteDiscount(c.id)}
                            className="text-red-500 hover:text-red-700 hover:underline font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
          {/* Bottom Floating Sidekick Bar matching exact screenshot */}
          <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 pointer-events-auto lg:ml-[114px]">
            <div className="bg-white/95 backdrop-blur-md border border-[#e3e3e3] rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.12)] px-4 py-2 flex items-center gap-4 text-[12px] text-[#616161]">
              <button
                type="button"
                onClick={() => setActiveTab("home")}
                className="flex items-center gap-2 font-medium text-[#303030] hover:text-black cursor-pointer"
              >
                <span className="w-5 h-5 rounded-md bg-purple-600 text-white text-[10px] flex items-center justify-center font-bold">
                  ✦
                </span>
                <span>Work with Sidekick</span>
              </button>
              <div className="flex items-center gap-2 text-[#616161] pl-2 border-l border-[#ebebeb]">
                <button type="button" onClick={() => setActiveTab("products")} title="Add product" className="hover:text-black cursor-pointer px-1">+</button>
                <button type="button" onClick={() => setActiveTab("home")} title="Voice" className="hover:text-black cursor-pointer px-1">🎙</button>
                <button type="button" onClick={() => setActiveTab("analytics")} title="Analytics" className="hover:text-black cursor-pointer px-1">📊</button>
                <Link href="/store" target="_blank" title="Preview store" className="hover:text-black px-1">🖥</Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Full Shopify-Style Order Detail & Edit Modal */}
      {selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          allOrders={orders}
          catalogProducts={catalogProducts}
          onClose={() => {
            setSelectedOrder(null);
            setShiprocketMessage(null);
            setVelocityMessage(null);
          }}
          onSelectOrder={(nextOrder) => {
            setSelectedOrder(nextOrder);
            setShiprocketMessage(null);
            setVelocityMessage(null);
          }}
          onOrderUpdated={(updatedOrder, updatedOrders) => {
            setOrders((prev) => {
              const next = Array.isArray(updatedOrders)
                ? updatedOrders
                : prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
              try {
                localStorage.setItem("lim_persisted_orders_v1", JSON.stringify(next));
              } catch {}
              return next;
            });
            setSelectedOrder(updatedOrder);
            setSaveToast(`Order #${updatedOrder.orderNumber} updated in database.`);
            setTimeout(() => setSaveToast(null), 3200);
          }}
          onPushToShiprocket={handlePushToShiprocket}
          isPushingShiprocket={isPushingShiprocket}
          shiprocketMessage={shiprocketMessage}
          onPushToVelocity={handlePushToVelocity}
          isPushingVelocity={isPushingVelocity}
          velocityMessage={velocityMessage}
          onCancelOrder={(orderId) => handleCancelOrders([orderId])}
          onRestoreOrder={(orderId) => handleRestoreOrders([orderId])}
          onDeleteOrder={(orderId) => handleDeleteOrders([orderId])}
          isCancellingOrder={isCancellingOrders}
          onUpdateStatus={handleUpdateOrderStatus}
        />
      )}
    {/* Settings Modal matching Screenshot 1 */}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />

      {/* Product Variant Editor Modal matching Screenshots 4 & 6 */}
      {editingProduct && (
        <ProductEditorModal
          product={editingProduct}
          isNew={isCreatingProduct}
          orders={orders}
          isOpen={!!editingProduct}
          onClose={() => {
            setEditingProduct(null);
            setIsCreatingProduct(false);
          }}
          onDeleteProduct={async (productId: string) => {
            await removeProductEverywhere(productId);
            setCatalogProducts((prev) =>
              prev.filter((p) => resolveClientCanonicalId(p.id) !== resolveClientCanonicalId(productId))
            );
            setSaveToast("Product deleted across store.");
            setTimeout(() => setSaveToast(null), 4000);
          }}
          onSave={async (updatedProduct: DetailedProduct) => {
            const nowTs = Date.now();
            const promotedImages = await Promise.all(
              (updatedProduct.images || []).map((img, i) =>
                ensureCloudMediaUrl(img, `${updatedProduct.id}-img-${i}`)
              )
            );
            const promotedVideo = updatedProduct.video
              ? await ensureCloudMediaUrl(updatedProduct.video, `${updatedProduct.id}-video`)
              : undefined;

            const record: DetailedProduct & { updatedAt: number } = {
              ...updatedProduct,
              images: promotedImages,
              video: promotedVideo,
              updatedAt: nowTs,
            };

            if (PRODUCT_CATALOG[record.id]) {
              PRODUCT_CATALOG[record.id] = {
                ...PRODUCT_CATALOG[record.id],
                ...record,
              };
            }

            // 1. Sync full media to IndexedDB
            try {
              await saveMediaToDB(record.id, {
                images: record.images,
                video: record.video,
              });
            } catch (e) {
              console.warn("IndexedDB sync warning:", e);
            }

            // 2. Sync metadata + permanent URLs to localStorage
            try {
              const stored = localStorage.getItem("lim_catalog_overrides_v1");
              const currentOverrides = stored ? JSON.parse(stored) : {};
              const safeVideo =
                record.video && record.video.length > 800000 ? undefined : record.video;
              currentOverrides[record.id] = {
                ...record,
                ...(safeVideo !== undefined ? { video: safeVideo } : {}),
              };
              localStorage.setItem("lim_catalog_overrides_v1", JSON.stringify(currentOverrides));

              if (!PRODUCT_CATALOG[record.id]) {
                const custRaw = localStorage.getItem("lim_custom_products_v1");
                const cust: DetailedProduct[] = custRaw ? JSON.parse(custRaw) : [];
                const idx = cust.findIndex((p) => p.id === record.id);
                if (idx >= 0) cust[idx] = record;
                else cust.push(record);
                localStorage.setItem("lim_custom_products_v1", JSON.stringify(cust));
              }
            } catch {
              console.warn("LocalStorage quota limit, media safely stored in IndexedDB");
            }

            // 3. Persist directly to /api/products cloud store
            let syncedToCloud = false;
            try {
              const isHeavyInlineVideo =
                record.video && record.video.startsWith("data:") && record.video.length > 3 * 1024 * 1024;
              const payload = {
                productId: record.id,
                updates: {
                  ...record,
                  ...(isHeavyInlineVideo ? { video: undefined } : {}),
                },
              };
              const res = await fetch("/api/products", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
              const json = await res.json();
              syncedToCloud = Boolean(json?.persistedToCloud);
            } catch (e) {
              console.warn("Server API sync:", e);
            }

            // 4. Broadcast real-time update to all storefront components & tabs
            broadcastCatalogUpdate(record);
            setCatalogProducts((prev) => {
              const exists = prev.some(
                (p) => p.id === record.id || p.slug === record.slug
              );
              if (!exists) return [...prev, record];
              return prev.map((p) =>
                p.id === record.id || p.slug === record.slug
                  ? {
                      ...p,
                      ...record,
                      images: Array.from(
                        new Set(record.images !== undefined ? record.images : p.images)
                      ),
                    }
                  : p
              );
            });

            setSaveToast(
              syncedToCloud
                ? "Saved & synced live across Mobile & PC!"
                : "Saved on this browser (Connect Cloud DB for cross-device mobile sync)"
            );
            setTimeout(() => setSaveToast(null), 5000);
            setEditingProduct(null);
            setIsCreatingProduct(false);
            fetchOrders();
          }}
        />
      )}
    </div>
  );
}