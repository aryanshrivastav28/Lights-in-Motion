import { getCloudValue, setCloudValue } from "./cloud-store";

export interface OrderItem {
  id: string;
  productId: string;
  title: string;
  variantId: string;
  variantName: string;
  sku?: string;
  isCustom?: boolean;
  price: number;
  compareAtPrice?: number;
  image: string;
  quantity: number;
}

export interface OrderShippingFee {
  id: string;
  name: string;
  amount: number;
}

export interface OrderEmailLog {
  kind: "confirmation" | "invoice" | "shipping" | "cancellation" | "custom";
  subject: string;
  to: string;
  status: "Delivered" | "Failed" | "Ready";
  provider?: string;
  error?: string;
  html: string;
}

export interface OrderTimelineEvent {
  id: string;
  message: string;
  detail?: string;
  author?: string;
  createdAt: string;
  type?: "system" | "comment" | "edit" | "payment" | "fulfillment" | "email";
  emailLog?: OrderEmailLog;
}

export interface StoreOrder {
  id: string;
  orderNumber: number;
  createdAt: string;
  cancelled?: boolean;
  cancelledAt?: string;
  restoreCount?: number;
  shiprocketOrderId?: number;
  shiprocketShipmentId?: number;
  shiprocketCancelled?: boolean;
  velocityOrderId?: string;
  velocityShipmentId?: string;
  velocityAwbCode?: string;
  velocityWarehouseId?: string;
  velocityCancelled?: boolean;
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
  channel?: string;
  deliveryStatus?:
    | ""
    | "Not shipped"
    | "Tracking added"
    | "In transit"
    | "Delivered"
    | "Failed delivery"
    | "Attempted delivery"
    | "Cancelled";
  deliveryMethod?: "Normal" | "Fast";
  shippingLabel?: string;
  shippingFees?: OrderShippingFee[];
  paidAmount?: number;
  timeline?: OrderTimelineEvent[];
  lastEditReason?: string;
  tags?: string[];
  referrer?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  total: number;
  notes?: string;
}

const ORDERS_KV_KEY = "lim_orders_v1";

// Strictly real orders only (zero mock data)
let ordersStore: StoreOrder[] = [];

function normalizeFakeShiprocketPlaceholder(orders: StoreOrder[]): {
  cleaned: StoreOrder[];
  changed: boolean;
} {
  let changed = false;
  const cleaned = orders.map((order) => {
    const tracking = order.fulfillment?.trackingNumber || "";
    const isPlaceholderTracking = tracking.startsWith("SR-SHP-");
    const isCancelled = order.cancelled || order.fulfillment?.status === "Cancelled";

    // Parse Shiprocket IDs from notes if missing
    let srOrderId = order.shiprocketOrderId;
    let srShipmentId = order.shiprocketShipmentId;
    if (!srOrderId && order.notes) {
      const mOrd = order.notes.match(/(?:Order ID:|ID:)\s*(\d+)/i);
      if (mOrd) srOrderId = Number(mOrd[1]);
    }
    if (!srShipmentId && order.notes) {
      const mShp = order.notes.match(/(?:Shipment ID:|Shipment:)\s*(\d+)/i);
      if (mShp) srShipmentId = Number(mShp[1]);
    }

    if (!isCancelled && isPlaceholderTracking) {
      changed = true;
      return {
        ...order,
        shiprocketOrderId: srOrderId,
        shiprocketShipmentId: srShipmentId,
        fulfillment: {
          ...order.fulfillment,
          status: "Unfulfilled" as const,
          trackingNumber: undefined,
          fulfilledAt: undefined,
        },
        deliveryStatus: undefined,
      };
    }

    if (
      (srOrderId !== undefined && order.shiprocketOrderId === undefined) ||
      (srShipmentId !== undefined && order.shiprocketShipmentId === undefined)
    ) {
      changed = true;
      return {
        ...order,
        shiprocketOrderId: srOrderId,
        shiprocketShipmentId: srShipmentId,
      };
    }

    return order;
  });

  return { cleaned, changed };
}

export async function getOrdersAsync(): Promise<StoreOrder[]> {
  const remote = await getCloudValue<StoreOrder[]>(ORDERS_KV_KEY, ordersStore);
  if (Array.isArray(remote)) {
    const { cleaned, changed } = normalizeFakeShiprocketPlaceholder(remote);
    ordersStore = cleaned;
    if (changed) {
      await setCloudValue(ORDERS_KV_KEY, ordersStore);
    }
  }
  return ordersStore;
}

export function getOrders(): StoreOrder[] {
  return ordersStore;
}

export async function syncOrdersAsync(incomingOrders: StoreOrder[]): Promise<StoreOrder[]> {
  await getOrdersAsync();
  const existingIds = new Set(ordersStore.map((o) => o.id));
  const newOrders = incomingOrders.filter((o) => !existingIds.has(o.id));
  if (newOrders.length > 0) {
    ordersStore = [...newOrders, ...ordersStore].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    await setCloudValue(ORDERS_KV_KEY, ordersStore);
  }
  return ordersStore;
}

export async function clearAllOrdersAsync(): Promise<void> {
  ordersStore = [];
  await setCloudValue(ORDERS_KV_KEY, []);
}

export async function addOrderAsync(newOrder: Omit<StoreOrder, "orderNumber">): Promise<StoreOrder> {
  await getOrdersAsync();
  const nextOrderNumber = (ordersStore[0]?.orderNumber || 1000) + 1;
  const order: StoreOrder = {
    ...newOrder,
    orderNumber: nextOrderNumber,
  };
  ordersStore = [order, ...ordersStore];
  await setCloudValue(ORDERS_KV_KEY, ordersStore);
  return order;
}

export async function updateOrderStatusAsync(
  orderId: string,
  updates: Partial<
    Pick<
      StoreOrder,
      | "payment"
      | "fulfillment"
      | "notes"
      | "deliveryStatus"
      | "deliveryMethod"
      | "tags"
      | "cancelled"
      | "cancelledAt"
      | "shiprocketOrderId"
      | "shiprocketShipmentId"
      | "shiprocketCancelled"
      | "velocityOrderId"
      | "velocityShipmentId"
      | "velocityAwbCode"
      | "velocityWarehouseId"
      | "velocityCancelled"
    >
  >
): Promise<StoreOrder | null> {
  await getOrdersAsync();
  const index = ordersStore.findIndex((o) => o.id === orderId);
  if (index === -1) return null;

  ordersStore[index] = {
    ...ordersStore[index],
    payment: {
      ...ordersStore[index].payment,
      ...(updates.payment || {}),
    },
    fulfillment: {
      ...ordersStore[index].fulfillment,
      ...(updates.fulfillment || {}),
    },
    notes: updates.notes !== undefined ? updates.notes : ordersStore[index].notes,
    deliveryStatus:
      updates.deliveryStatus !== undefined
        ? updates.deliveryStatus
        : ordersStore[index].deliveryStatus,
    deliveryMethod:
      updates.deliveryMethod !== undefined
        ? updates.deliveryMethod
        : ordersStore[index].deliveryMethod,
    tags: updates.tags !== undefined ? updates.tags : ordersStore[index].tags,
    cancelled: updates.cancelled !== undefined ? updates.cancelled : ordersStore[index].cancelled,
    cancelledAt:
      updates.cancelledAt !== undefined ? updates.cancelledAt : ordersStore[index].cancelledAt,
    shiprocketOrderId:
      "shiprocketOrderId" in updates
        ? updates.shiprocketOrderId
        : ordersStore[index].shiprocketOrderId,
    shiprocketShipmentId:
      "shiprocketShipmentId" in updates
        ? updates.shiprocketShipmentId
        : ordersStore[index].shiprocketShipmentId,
    shiprocketCancelled:
      "shiprocketCancelled" in updates
        ? updates.shiprocketCancelled
        : ordersStore[index].shiprocketCancelled,
    velocityOrderId:
      "velocityOrderId" in updates
        ? updates.velocityOrderId
        : ordersStore[index].velocityOrderId,
    velocityShipmentId:
      "velocityShipmentId" in updates
        ? updates.velocityShipmentId
        : ordersStore[index].velocityShipmentId,
    velocityAwbCode:
      "velocityAwbCode" in updates
        ? updates.velocityAwbCode
        : ordersStore[index].velocityAwbCode,
    velocityWarehouseId:
      "velocityWarehouseId" in updates
        ? updates.velocityWarehouseId
        : ordersStore[index].velocityWarehouseId,
    velocityCancelled:
      "velocityCancelled" in updates
        ? updates.velocityCancelled
        : ordersStore[index].velocityCancelled,
  };

  await setCloudValue(ORDERS_KV_KEY, ordersStore);
  return ordersStore[index];
}

export interface EditOrderPayload {
  items?: OrderItem[];
  discount?: number;
  discountCode?: string;
  shipping?: number;
  shippingLabel?: string;
  shippingFees?: OrderShippingFee[];
  paidAmount?: number;
  customer?: Partial<StoreOrder["customer"]>;
  delivery?: Partial<StoreOrder["delivery"]>;
  payment?: Partial<StoreOrder["payment"]>;
  fulfillment?: Partial<StoreOrder["fulfillment"]>;
  deliveryStatus?: StoreOrder["deliveryStatus"];
  deliveryMethod?: StoreOrder["deliveryMethod"];
  notes?: string;
  tags?: string[];
  reason?: string;
  timelineEvent?: Omit<OrderTimelineEvent, "id" | "createdAt"> & {
    id?: string;
    createdAt?: string;
  };
}

export async function editOrderAsync(
  orderId: string,
  payload: EditOrderPayload
): Promise<{ order: StoreOrder; orders: StoreOrder[] } | null> {
  await getOrdersAsync();
  const index = ordersStore.findIndex((o) => o.id === orderId);
  if (index === -1) return null;

  const existing = ordersStore[index];
  const nextItems = Array.isArray(payload.items) ? payload.items : existing.items;
  const computedSubtotal = nextItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1),
    0
  );
  const nextDiscount =
    payload.discount !== undefined ? Math.max(0, Number(payload.discount) || 0) : existing.discount || 0;

  let nextShipping = existing.shipping || 0;
  let nextShippingFees = existing.shippingFees;
  let nextShippingLabel = existing.shippingLabel;

  if (Array.isArray(payload.shippingFees)) {
    nextShippingFees = payload.shippingFees.map((f, idx) => ({
      id: f.id || `fee_${Date.now()}_${idx}`,
      name: (f.name || "Shipping").trim(),
      amount: Math.max(0, Number(f.amount) || 0),
    }));
    nextShipping = nextShippingFees.reduce((sum, f) => sum + f.amount, 0);
    nextShippingLabel =
      payload.shippingLabel !== undefined
        ? payload.shippingLabel
        : nextShippingFees.length > 0
          ? nextShippingFees.map((f) => f.name).join(" + ")
          : existing.deliveryMethod || "Normal";
  } else if (payload.shipping !== undefined) {
    nextShipping = Math.max(0, Number(payload.shipping) || 0);
    if (payload.shippingLabel !== undefined) {
      nextShippingLabel = payload.shippingLabel;
    }
  } else if (payload.shippingLabel !== undefined) {
    nextShippingLabel = payload.shippingLabel;
  }

  const nextSubtotal = Array.isArray(payload.items) ? computedSubtotal : existing.subtotal;
  const nextTotal = Math.max(0, nextSubtotal - nextDiscount + nextShipping);

  const existingTimeline = Array.isArray(existing.timeline) ? [...existing.timeline] : [];
  if (payload.timelineEvent && payload.timelineEvent.message?.trim()) {
    existingTimeline.unshift({
      id: payload.timelineEvent.id || `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      message: payload.timelineEvent.message.trim(),
      detail: payload.timelineEvent.detail,
      author: payload.timelineEvent.author || "Admin Staff",
      createdAt: payload.timelineEvent.createdAt || new Date().toISOString(),
      type: payload.timelineEvent.type || "edit",
      emailLog: payload.timelineEvent.emailLog,
    });
  }

  const updated: StoreOrder = {
    ...existing,
    items: nextItems,
    subtotal: nextSubtotal,
    discount: nextDiscount,
    discountCode:
      payload.discountCode !== undefined ? payload.discountCode : existing.discountCode,
    shipping: nextShipping,
    shippingLabel: nextShippingLabel,
    shippingFees: nextShippingFees,
    total: nextTotal,
    paidAmount:
      payload.paidAmount !== undefined
        ? Math.max(0, Number(payload.paidAmount) || 0)
        : payload.payment?.status === "Paid"
          ? nextTotal
          : payload.payment?.status === "Pending" || payload.payment?.status === "Refunded"
            ? 0
            : existing.paidAmount,
    customer: payload.customer ? { ...existing.customer, ...payload.customer } : existing.customer,
    delivery: payload.delivery ? { ...existing.delivery, ...payload.delivery } : existing.delivery,
    payment: payload.payment ? { ...existing.payment, ...payload.payment } : existing.payment,
    fulfillment: payload.fulfillment
      ? { ...existing.fulfillment, ...payload.fulfillment }
      : existing.fulfillment,
    deliveryStatus:
      payload.deliveryStatus !== undefined ? payload.deliveryStatus : existing.deliveryStatus,
    deliveryMethod:
      payload.deliveryMethod !== undefined ? payload.deliveryMethod : existing.deliveryMethod,
    notes: payload.notes !== undefined ? payload.notes : existing.notes,
    tags: payload.tags !== undefined ? payload.tags : existing.tags,
    lastEditReason:
      payload.reason !== undefined ? payload.reason : existing.lastEditReason,
    timeline: existingTimeline.slice(0, 50),
  };

  ordersStore = ordersStore.map((o) => (o.id === orderId ? updated : o));
  await setCloudValue(ORDERS_KV_KEY, ordersStore);
  return { order: updated, orders: ordersStore };
}

export async function cancelOrdersAsync(orderIds: string[]): Promise<{
  cancelledOrders: StoreOrder[];
  orders: StoreOrder[];
}> {
  await getOrdersAsync();
  const idSet = new Set(orderIds);
  const nowIso = new Date().toISOString();
  const cancelledOrders: StoreOrder[] = [];

  ordersStore = ordersStore.map((order) => {
    if (!idSet.has(order.id)) return order;
    const updated: StoreOrder = {
      ...order,
      cancelled: true,
      cancelledAt: order.cancelledAt || nowIso,
      fulfillment: {
        ...order.fulfillment,
        status: "Cancelled",
      },
      deliveryStatus: "Cancelled",
      payment: {
        ...order.payment,
        status: order.payment.status === "Paid" ? "Refunded" : order.payment.status,
      },
      notes: order.notes
        ? `${order.notes} | Cancelled by admin`
        : "Cancelled by admin",
    };
    cancelledOrders.push(updated);
    return updated;
  });

  if (cancelledOrders.length > 0) {
    await setCloudValue(ORDERS_KV_KEY, ordersStore);
  }

  return { cancelledOrders, orders: ordersStore };
}

export async function restoreOrdersAsync(orderIds: string[]): Promise<{
  restoredOrders: StoreOrder[];
  orders: StoreOrder[];
}> {
  await getOrdersAsync();
  const idSet = new Set(orderIds);
  const restoredOrders: StoreOrder[] = [];

  ordersStore = ordersStore.map((order) => {
    if (!idSet.has(order.id)) return order;
    const isCurrentlyCancelled =
      Boolean(order.cancelled) || order.fulfillment.status === "Cancelled";
    if (!isCurrentlyCancelled) return order;

    const nextRestoreCount = (order.restoreCount || 0) + 1;
    const restoredPaymentStatus: StoreOrder["payment"]["status"] =
      order.payment.status === "Refunded"
        ? order.payment.method === "razorpay" || (order.paidAmount || 0) > 0
          ? "Paid"
          : "Pending"
        : order.payment.status;

    const cleanedNotes = (order.notes || "")
      .split("|")
      .map((s) => s.trim())
      .filter((s) => s && !/^Cancelled by admin$/i.test(s))
      .join(" | ");

    const hasActiveVelocity = Boolean(order.velocityOrderId) && !order.velocityCancelled;
    const restoredAwb = hasActiveVelocity ? order.velocityAwbCode : undefined;
    const updated: StoreOrder = {
      ...order,
      cancelled: false,
      cancelledAt: undefined,
      restoreCount: nextRestoreCount,
      shiprocketOrderId: undefined,
      shiprocketShipmentId: undefined,
      shiprocketCancelled: hasActiveVelocity ? true : false,
      velocityOrderId: hasActiveVelocity ? order.velocityOrderId : undefined,
      velocityShipmentId: hasActiveVelocity ? order.velocityShipmentId : undefined,
      velocityAwbCode: restoredAwb,
      velocityCancelled: false,
      fulfillment: {
        status: restoredAwb ? "In Transit" : "Unfulfilled",
        trackingNumber: restoredAwb,
        carrier: restoredAwb ? "Velocity Shipping" : undefined,
        fulfilledAt: restoredAwb ? order.fulfillment.fulfilledAt || new Date().toISOString() : undefined,
      },
      deliveryStatus: restoredAwb ? "In transit" : "Not shipped",
      payment: {
        ...order.payment,
        status: restoredPaymentStatus,
      },
      notes: cleanedNotes || undefined,
    };
    restoredOrders.push(updated);
    return updated;
  });

  if (restoredOrders.length > 0) {
    await setCloudValue(ORDERS_KV_KEY, ordersStore);
  }
  return { restoredOrders, orders: ordersStore };
}

export async function deleteOrdersAsync(orderIds: string[]): Promise<{
  deletedOrders: StoreOrder[];
  orders: StoreOrder[];
}> {
  await getOrdersAsync();
  const idSet = new Set(orderIds);
  const deletedOrders = ordersStore.filter((o) => idSet.has(o.id));
  if (deletedOrders.length > 0) {
    ordersStore = ordersStore.filter((o) => !idSet.has(o.id));
    await setCloudValue(ORDERS_KV_KEY, ordersStore);
  }
  return { deletedOrders, orders: ordersStore };
}
