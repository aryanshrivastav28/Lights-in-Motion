import React from "react";
import { getOrdersAsync } from "@/lib/data/orders-store";
import {
  sanitizeOrderForCustomerView,
  verifyOrderViewToken,
} from "@/lib/security/order-token";
import { LiveOrderTracker } from "@/components/orders/LiveOrderTracker";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function CustomerOrderStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ key?: string }>;
}) {
  const { id } = await params;
  const { key } = await searchParams;
  const decodedId = decodeURIComponent(id || "").trim();

  const orders = await getOrdersAsync();
  const matched = orders.find(
    (o) =>
      o.id.toUpperCase() === decodedId.toUpperCase() ||
      String(o.orderNumber) === decodedId.replace(/^#/, "")
  );

  const verifiedOrder =
    matched && verifyOrderViewToken(matched, key)
      ? sanitizeOrderForCustomerView(matched)
      : null;

  return (
    <LiveOrderTracker
      orderId={decodedId}
      accessKey={key}
      initialOrder={verifiedOrder}
    />
  );
}
