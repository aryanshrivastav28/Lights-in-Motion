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
    status: "Unfulfilled" | "Fulfilled" | "In Transit" | "Delivered";
    trackingNumber?: string;
    carrier?: string;
    fulfilledAt?: string;
  };
  channel?: string;
  deliveryStatus?: "In transit" | "Tracking added" | "Delivered" | "Failed delivery" | "Attempted delivery";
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

export async function getOrdersAsync(): Promise<StoreOrder[]> {
  const remote = await getCloudValue<StoreOrder[]>(ORDERS_KV_KEY, ordersStore);
  if (Array.isArray(remote)) {
    ordersStore = remote;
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
  updates: Partial<Pick<StoreOrder, "payment" | "fulfillment" | "notes" | "deliveryStatus" | "deliveryMethod" | "tags">>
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
    deliveryStatus: updates.deliveryStatus !== undefined ? updates.deliveryStatus : ordersStore[index].deliveryStatus,
    deliveryMethod: updates.deliveryMethod !== undefined ? updates.deliveryMethod : ordersStore[index].deliveryMethod,
    tags: updates.tags !== undefined ? updates.tags : ordersStore[index].tags,
  };

  await setCloudValue(ORDERS_KV_KEY, ordersStore);
  return ordersStore[index];
}
