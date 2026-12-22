import {
  editOrderAsync,
  getOrdersAsync,
  updateOrderStatusAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { sendOrderShippingUpdateEmail } from "@/lib/email/mailer";

let lastSyncCompletedAt = 0;
let inflightSyncPromise: Promise<{
  updatedCount: number;
  orders: StoreOrder[];
}> | null = null;

export function mapShiprocketStatusToStore(
  rawStatus?: string,
  awbCode?: string
): {
  fulfillmentStatus: StoreOrder["fulfillment"]["status"];
  deliveryStatus: StoreOrder["deliveryStatus"];
  cancelled: boolean;
} {
  const upper = String(rawStatus || "").trim().toUpperCase();
  const hasAwb = Boolean(awbCode && awbCode.trim());

  if (upper.includes("CANCEL")) {
    return {
      fulfillmentStatus: "Cancelled",
      deliveryStatus: "Cancelled",
      cancelled: true,
    };
  }

  if (upper.includes("UNDELIVERED") || upper.includes("NDR")) {
    return {
      fulfillmentStatus: "In Transit",
      deliveryStatus: "Attempted delivery",
      cancelled: false,
    };
  }

  if (
    upper.includes("RTO") ||
    upper.includes("LOST") ||
    upper.includes("DAMAGED") ||
    upper.includes("FAILED")
  ) {
    return {
      fulfillmentStatus: "In Transit",
      deliveryStatus: "Failed delivery",
      cancelled: false,
    };
  }

  if (upper.includes("DELIVERED")) {
    return {
      fulfillmentStatus: "Delivered",
      deliveryStatus: "Delivered",
      cancelled: false,
    };
  }

  if (
    upper.includes("OUT FOR DELIVERY") ||
    upper.includes("IN TRANSIT") ||
    upper.includes("PICKED UP") ||
    upper.includes("SHIPPED") ||
    upper.includes("REACHED") ||
    upper.includes("DISPATCHED") ||
    upper.includes("HANDED OVER")
  ) {
    return {
      fulfillmentStatus: "In Transit",
      deliveryStatus: "In transit",
      cancelled: false,
    };
  }

  if (
    hasAwb ||
    upper.includes("PICKUP SCHEDULED") ||
    upper.includes("OUT FOR PICKUP") ||
    upper.includes("PICKUP") ||
    upper.includes("MANIFEST") ||
    upper.includes("READY TO SHIP") ||
    upper.includes("AWB") ||
    upper.includes("LABEL")
  ) {
    return {
      fulfillmentStatus: "Fulfilled",
      deliveryStatus: "Tracking added",
      cancelled: false,
    };
  }

  return {
    fulfillmentStatus: "Unfulfilled",
    deliveryStatus: "Not shipped",
    cancelled: false,
  };
}

export async function applyShiprocketSnapshotToOrder(
  order: StoreOrder,
  snapshot: {
    shiprocketOrderId?: number;
    shipmentId?: number;
    status?: string;
    awbCode?: string;
    courierName?: string;
  },
  sendEmails = true
): Promise<{ changed: boolean; order: StoreOrder }> {
  const mapped = mapShiprocketStatusToStore(snapshot.status, snapshot.awbCode);

  // If Shiprocket was cancelled by the merchant (e.g. they chose to ship via Velocity instead),
  // detach the cancelled Shiprocket reference WITHOUT cancelling the live store order or Velocity shipment.
  const hasActiveVelocity =
    (Boolean(order.velocityOrderId) || Boolean(order.velocityAwbCode)) &&
    !order.velocityCancelled;

  if (mapped.cancelled && hasActiveVelocity) {
    const detached = await updateOrderStatusAsync(order.id, {
      shiprocketOrderId: undefined,
      shiprocketShipmentId: undefined,
      shiprocketCancelled: true,
    });
    if (!detached) {
      return { changed: false, order };
    }
    const logged = await editOrderAsync(order.id, {
      timelineEvent: {
        message: "Cancelled on Shiprocket only — Order kept live for Velocity Shipping",
        detail: snapshot.shiprocketOrderId
          ? `Shiprocket #${snapshot.shiprocketOrderId} cancelled`
          : undefined,
        author: "Shiprocket Sync",
        type: "fulfillment",
      },
    }).catch(() => null);
    return { changed: true, order: logged?.order || detached };
  }

  const nextSrOrderId = snapshot.shiprocketOrderId || order.shiprocketOrderId;
  const nextShipmentId = snapshot.shipmentId || order.shiprocketShipmentId;
  const nextAwb = snapshot.awbCode || order.fulfillment.trackingNumber;
  const nextCarrier = snapshot.courierName || order.fulfillment.carrier;

  const shouldPreserveHigherStatus =
    mapped.fulfillmentStatus === "Unfulfilled" &&
    (order.fulfillment.status === "Fulfilled" ||
      order.fulfillment.status === "In Transit" ||
      order.fulfillment.status === "Delivered");
  const effectiveFulfillmentStatus = shouldPreserveHigherStatus
    ? order.fulfillment.status
    : mapped.fulfillmentStatus;
  const effectiveDeliveryStatus = shouldPreserveHigherStatus
    ? order.deliveryStatus
    : mapped.deliveryStatus;

  const shouldSetFulfilledAt =
    (effectiveFulfillmentStatus === "Fulfilled" ||
      effectiveFulfillmentStatus === "In Transit" ||
      effectiveFulfillmentStatus === "Delivered") &&
    !order.fulfillment.fulfilledAt;

  const hasChanges =
    nextSrOrderId !== order.shiprocketOrderId ||
    nextShipmentId !== order.shiprocketShipmentId ||
    mapped.cancelled !== Boolean(order.cancelled) ||
    effectiveFulfillmentStatus !== order.fulfillment.status ||
    effectiveDeliveryStatus !== order.deliveryStatus ||
    nextAwb !== order.fulfillment.trackingNumber ||
    nextCarrier !== order.fulfillment.carrier;

  if (!hasChanges) {
    return { changed: false, order };
  }

  const updated = await updateOrderStatusAsync(order.id, {
    cancelled: mapped.cancelled,
    shiprocketOrderId: nextSrOrderId,
    shiprocketShipmentId: nextShipmentId,
    fulfillment: {
      ...order.fulfillment,
      status: effectiveFulfillmentStatus,
      trackingNumber: nextAwb,
      carrier: nextCarrier,
      fulfilledAt: shouldSetFulfilledAt
        ? new Date().toISOString()
        : order.fulfillment.fulfilledAt,
    },
    deliveryStatus: effectiveDeliveryStatus,
  });

  if (!updated) {
    return { changed: false, order };
  }

  const statusProgressedToShipping =
    (mapped.fulfillmentStatus === "Fulfilled" ||
      mapped.fulfillmentStatus === "In Transit" ||
      mapped.fulfillmentStatus === "Delivered") &&
    (mapped.fulfillmentStatus !== order.fulfillment.status ||
      (nextAwb && nextAwb !== order.fulfillment.trackingNumber));

  let latestOrder = updated;

  const detailText = [
    snapshot.status ? `Shiprocket status: ${snapshot.status}` : null,
    nextCarrier ? `Courier: ${nextCarrier}` : null,
    nextAwb ? `AWB: ${nextAwb}` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const timelineRes = await editOrderAsync(order.id, {
    timelineEvent: {
      message: `Shiprocket synced: ${mapped.fulfillmentStatus} (${mapped.deliveryStatus})`,
      detail: detailText || undefined,
      author: "Shiprocket Sync",
      type: "fulfillment",
    },
  }).catch(() => null);

  if (timelineRes?.order) {
    latestOrder = timelineRes.order;
  }

  if (sendEmails && statusProgressedToShipping && latestOrder.customer?.email) {
    const alreadySentSameStatus = (latestOrder.timeline || []).some(
      (evt) =>
        evt.type === "email" &&
        evt.emailLog?.kind === "shipping" &&
        evt.emailLog.status === "Delivered" &&
        evt.emailLog.subject.includes(nextAwb || mapped.fulfillmentStatus)
    );

    if (!alreadySentSameStatus) {
      const mailRes = await sendOrderShippingUpdateEmail(latestOrder).catch(() => null);
      if (mailRes) {
        const custName = `${latestOrder.customer.firstName} ${
          latestOrder.customer.lastName || ""
        }`.trim();
        const emailLogged = await editOrderAsync(order.id, {
          timelineEvent: {
            message: mailRes.delivered
              ? `Shipping confirmation email was sent to ${custName} (${latestOrder.customer.email}).`
              : `Shipping confirmation email failed for ${custName} (${latestOrder.customer.email}).`,
            author: "Email Automation",
            type: "email",
            emailLog: {
              kind: "shipping",
              subject: mailRes.subject,
              to: latestOrder.customer.email,
              status: mailRes.delivered ? "Delivered" : "Failed",
              provider: mailRes.provider,
              error: mailRes.error,
              html: mailRes.html,
            },
          },
        }).catch(() => null);
        if (emailLogged?.order) {
          latestOrder = emailLogged.order;
        }
      }
    }
  }

  return { changed: true, order: latestOrder };
}

export async function syncOrdersWithShiprocket(options?: {
  force?: boolean;
  sendEmails?: boolean;
  minIntervalMs?: number;
}): Promise<{ updatedCount: number; orders: StoreOrder[] }> {
  const force = Boolean(options?.force);
  const sendEmails = options?.sendEmails !== false;
  const minIntervalMs = options?.minIntervalMs ?? 20000;

  if (!shiprocket.isConfigured()) {
    const orders = await getOrdersAsync();
    return { updatedCount: 0, orders };
  }

  const now = Date.now();
  if (!force && now - lastSyncCompletedAt < minIntervalMs) {
    const orders = await getOrdersAsync();
    return { updatedCount: 0, orders };
  }

  if (inflightSyncPromise) {
    return inflightSyncPromise;
  }

  inflightSyncPromise = (async () => {
    try {
      const currentOrders = await getOrdersAsync();
      const recentSrOrders = await shiprocket.listRecentOrders(50);
      const bySrId = new Map(recentSrOrders.map((r) => [r.shiprocketOrderId, r]));
      const byExactChannelId = new Map(
        recentSrOrders.map((r) => [r.channelOrderId.toUpperCase(), r])
      );

      let updatedCount = 0;

      for (const order of currentOrders) {
        if (order.cancelled || order.fulfillment.status === "Cancelled") continue;
        if (order.shiprocketCancelled && !order.shiprocketOrderId) continue;

        const expectedChannelId = order.restoreCount
          ? `${order.id}-R${order.restoreCount}`.toUpperCase()
          : order.id.toUpperCase();

        const fromList = order.shiprocketOrderId
          ? bySrId.get(order.shiprocketOrderId)
          : byExactChannelId.get(expectedChannelId);

        if (fromList) {
          // Never adopt an orphaned CANCELED Shiprocket order onto an order with no linked Shiprocket ID
          const isStaleCancel =
            !order.shiprocketOrderId &&
            String(fromList.status || "").toUpperCase().includes("CANCEL");
          if (isStaleCancel) continue;

          const res = await applyShiprocketSnapshotToOrder(
            order,
            {
              shiprocketOrderId: fromList.shiprocketOrderId,
              shipmentId: fromList.shipmentId,
              status: fromList.status,
              awbCode: fromList.awbCode,
              courierName: fromList.courierName,
            },
            sendEmails
          );
          if (res.changed) updatedCount += 1;
          continue;
        }

        if (!order.shiprocketOrderId) continue;

        const sr = await shiprocket.getOrderStatus(order.shiprocketOrderId);
        if (!sr.success) continue;

        const res = await applyShiprocketSnapshotToOrder(
          order,
          {
            shiprocketOrderId: order.shiprocketOrderId,
            shipmentId: sr.shipmentId,
            status: sr.status,
            awbCode: sr.awbCode,
            courierName: sr.courierName,
          },
          sendEmails
        );
        if (res.changed) updatedCount += 1;
      }

      lastSyncCompletedAt = Date.now();
      const freshOrders = await getOrdersAsync();
      return { updatedCount, orders: freshOrders };
    } finally {
      inflightSyncPromise = null;
    }
  })();

  return inflightSyncPromise;
}
