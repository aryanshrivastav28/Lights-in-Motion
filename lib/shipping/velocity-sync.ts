import {
  editOrderAsync,
  getOrdersAsync,
  updateOrderStatusAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { velocity } from "@/lib/shipping/velocity";
import { mapShiprocketStatusToStore } from "@/lib/shipping/shiprocket-sync";
import { sendOrderShippingUpdateEmail } from "@/lib/email/mailer";

let lastVelocitySyncAt = 0;
let inflightVelocitySync: Promise<{
  updatedCount: number;
  orders: StoreOrder[];
}> | null = null;

export async function applyVelocitySnapshotToOrder(
  order: StoreOrder,
  snapshot: {
    velocityOrderId?: string;
    velocityShipmentId?: string;
    status?: string;
    subStatus?: string;
    awbCode?: string;
    courierName?: string;
  },
  sendEmails = true
): Promise<{ changed: boolean; order: StoreOrder }> {
  const mapped = mapShiprocketStatusToStore(snapshot.status, snapshot.awbCode);

  const hasActiveShiprocket = Boolean(order.shiprocketOrderId) && !order.shiprocketCancelled;
  if (mapped.cancelled && hasActiveShiprocket) {
    const detached = await updateOrderStatusAsync(order.id, {
      velocityOrderId: undefined,
      velocityShipmentId: undefined,
      velocityAwbCode: undefined,
      velocityCancelled: true,
    });
    if (!detached) {
      return { changed: false, order };
    }
    const logged = await editOrderAsync(order.id, {
      timelineEvent: {
        message: "Cancelled on Velocity only — Order kept live for Shiprocket",
        author: "Velocity Sync",
        type: "fulfillment",
      },
    }).catch(() => null);
    return { changed: true, order: logged?.order || detached };
  }

  const nextVelOrderId = snapshot.velocityOrderId || order.velocityOrderId;
  const nextVelShipmentId = snapshot.velocityShipmentId || order.velocityShipmentId;
  const nextVelAwb = snapshot.awbCode || order.velocityAwbCode;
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
    nextVelOrderId !== order.velocityOrderId ||
    nextVelShipmentId !== order.velocityShipmentId ||
    nextVelAwb !== order.velocityAwbCode ||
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
    velocityOrderId: nextVelOrderId,
    velocityShipmentId: nextVelShipmentId,
    velocityAwbCode: nextVelAwb,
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
    snapshot.status ? `Velocity status: ${snapshot.status}` : null,
    snapshot.subStatus ? `Detail: ${snapshot.subStatus}` : null,
    nextCarrier ? `Courier: ${nextCarrier}` : null,
    nextAwb ? `AWB: ${nextAwb}` : null,
  ]
    .filter(Boolean)
    .join(" • ");

  const timelineRes = await editOrderAsync(order.id, {
    timelineEvent: {
      message: `Velocity synced: ${mapped.fulfillmentStatus} (${mapped.deliveryStatus})`,
      detail: detailText || undefined,
      author: "Velocity Sync",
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

export async function syncOrdersWithVelocity(options?: {
  force?: boolean;
  sendEmails?: boolean;
  minIntervalMs?: number;
}): Promise<{ updatedCount: number; orders: StoreOrder[] }> {
  const force = Boolean(options?.force);
  const sendEmails = options?.sendEmails !== false;
  const minIntervalMs = options?.minIntervalMs ?? 20000;

  if (!velocity.isConfigured()) {
    const orders = await getOrdersAsync();
    return { updatedCount: 0, orders };
  }

  const now = Date.now();
  if (!force && now - lastVelocitySyncAt < minIntervalMs) {
    const orders = await getOrdersAsync();
    return { updatedCount: 0, orders };
  }

  if (inflightVelocitySync) {
    return inflightVelocitySync;
  }

  inflightVelocitySync = (async () => {
    try {
      const currentOrders = await getOrdersAsync();
      const awbToOrders = new Map<string, StoreOrder[]>();

      for (const order of currentOrders) {
        if (order.cancelled || order.fulfillment.status === "Cancelled") continue;
        const awb = (
          order.velocityAwbCode ||
          (order.velocityOrderId ? order.fulfillment.trackingNumber : "")
        )?.trim();
        if (!awb) continue;
        const list = awbToOrders.get(awb.toUpperCase()) || [];
        list.push(order);
        awbToOrders.set(awb.toUpperCase(), list);
      }

      let updatedCount = 0;
      const awbs = Array.from(awbToOrders.keys());
      if (awbs.length > 0) {
        const tracks = await velocity.trackAwbs(awbs);
        for (const tr of tracks) {
          const matching = awbToOrders.get(tr.awbCode.toUpperCase()) || [];
          for (const ord of matching) {
            const res = await applyVelocitySnapshotToOrder(
              ord,
              {
                velocityOrderId: tr.orderId || ord.velocityOrderId,
                velocityShipmentId: tr.shipmentId || ord.velocityShipmentId,
                status: tr.status,
                subStatus: tr.subStatus,
                awbCode: tr.awbCode,
                courierName: tr.courierName,
              },
              sendEmails
            );
            if (res.changed) updatedCount += 1;
          }
        }
      }

      lastVelocitySyncAt = Date.now();
      const freshOrders = await getOrdersAsync();
      return { updatedCount, orders: freshOrders };
    } finally {
      inflightVelocitySync = null;
    }
  })();

  return inflightVelocitySync;
}
