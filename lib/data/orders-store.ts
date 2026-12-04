import { getCloudValue, setCloudValue } from "./cloud-store";

export interface OrderItem {
  id: string;
  productId: string;
  title: string;
  variantId: string;
  variantName: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  quantity: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: number;
  createdAt: string;
  cancelled?: boolean;
  cancelledAt?: string;
  shiprocketOrderId?: number;
  shiprocketShipmentId?: number;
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
      updates.shiprocketOrderId !== undefined
        ? updates.shiprocketOrderId
        : ordersStore[index].shiprocketOrderId,
    shiprocketShipmentId:
      updates.shiprocketShipmentId !== undefined
        ? updates.shiprocketShipmentId
        : ordersStore[index].shiprocketShipmentId,
  };

  await setCloudValue(ORDERS_KV_KEY, ordersStore);
  return ordersStore[index];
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
