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

// In-memory store starting with ZERO mock data — strictly real orders only
let ordersStore: StoreOrder[] = [];

export function getOrders(): StoreOrder[] {
  return ordersStore;
}

export function syncOrders(incomingOrders: StoreOrder[]): StoreOrder[] {
  const existingIds = new Set(ordersStore.map((o) => o.id));
  const newOrders = incomingOrders.filter((o) => !existingIds.has(o.id));
  if (newOrders.length > 0) {
    ordersStore = [...newOrders, ...ordersStore].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  return ordersStore;
}

export function clearAllOrders(): void {
  ordersStore = [];
}

export function addOrder(newOrder: Omit<StoreOrder, "orderNumber">): StoreOrder {
  const nextOrderNumber = (ordersStore[0]?.orderNumber || 1000) + 1;
  const order: StoreOrder = {
    ...newOrder,
    orderNumber: nextOrderNumber,
  };
  ordersStore = [order, ...ordersStore];
  return order;
}

export function updateOrderStatus(
  orderId: string,
  updates: Partial<Pick<StoreOrder, "payment" | "fulfillment" | "notes" | "deliveryStatus" | "deliveryMethod" | "tags">>
): StoreOrder | null {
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

  return ordersStore[index];
}
