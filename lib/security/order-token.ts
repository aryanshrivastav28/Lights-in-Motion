import crypto from "crypto";
import type { StoreOrder } from "@/lib/data/orders-store";

function getSigningSecret(): string {
  return (
    process.env.ORDER_VIEW_SECRET?.trim() ||
    process.env.AUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "lim_order_status_signing_v1"
  );
}

export function createOrderViewToken(
  order: Pick<StoreOrder, "id" | "orderNumber" | "createdAt">
): string {
  const payload = `${order.id}:${order.orderNumber}:${order.createdAt || ""}`;
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("hex")
    .slice(0, 24);
}

export function verifyOrderViewToken(
  order: Pick<StoreOrder, "id" | "orderNumber" | "createdAt">,
  token?: string | null
): boolean {
  if (!token || typeof token !== "string") return false;
  const expected = createOrderViewToken(order);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(token.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildOrderTrackingUrl(
  order: Pick<StoreOrder, "id" | "orderNumber" | "createdAt">
): string {
  const token = createOrderViewToken(order);
  return `https://lightinmotionofficial.com/orders/${encodeURIComponent(order.id)}?key=${token}`;
}

export function sanitizeOrderForCustomerView(order: StoreOrder) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    createdAt: order.createdAt,
    cancelled: Boolean(order.cancelled || order.fulfillment.status === "Cancelled"),
    cancelledAt: order.cancelledAt,
    shiprocketOrderId: order.shiprocketOrderId,
    customer: {
      firstName: order.customer.firstName,
      lastName: order.customer.lastName,
      email: order.customer.email,
      phone: order.customer.phone,
    },
    delivery: order.delivery,
    payment: {
      method: order.payment.method,
      status: order.payment.status,
      transactionId: order.payment.transactionId,
    },
    fulfillment: order.fulfillment,
    deliveryStatus: order.deliveryStatus,
    deliveryMethod: order.deliveryMethod,
    shippingLabel: order.shippingLabel,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    discountCode: order.discountCode,
    shipping: order.shipping,
    total: order.total,
    paidAmount: order.paidAmount,
  };
}
