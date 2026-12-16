import { NextRequest, NextResponse } from "next/server";
import {
  getOrdersAsync,
  addOrderAsync,
  updateOrderStatusAsync,
  editOrderAsync,
  cancelOrdersAsync,
  deleteOrdersAsync,
  syncOrdersAsync,
  clearAllOrdersAsync,
  type StoreOrder,
} from "@/lib/data/orders-store";
import { incrementDiscountUsageAsync } from "@/lib/data/discounts-store";
import { shiprocket } from "@/lib/shipping/shiprocket";
import { syncOrdersWithShiprocket } from "@/lib/shipping/shiprocket-sync";
import { velocity } from "@/lib/shipping/velocity";
import { syncOrdersWithVelocity } from "@/lib/shipping/velocity-sync";
import {
  buildOrderConfirmationEmailData,
  buildOrderShippingEmailData,
  sendOrderInvoiceEmails,
  sendOrderInvoiceToCustomer,
  sendOrderShippingUpdateEmail,
} from "@/lib/email/mailer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(req: NextRequest) {
  try {
    const syncRequested = req.nextUrl.searchParams.get("sync") === "1";
    const forceSync = req.nextUrl.searchParams.get("force") === "1";

    let orders: StoreOrder[];
    let syncedCount = 0;

    if (syncRequested && (shiprocket.isConfigured() || velocity.isConfigured())) {
      const syncOutcome = await Promise.race([
        (async () => {
          const [srRes, velRes] = await Promise.all([
            shiprocket.isConfigured()
              ? syncOrdersWithShiprocket({ force: forceSync, sendEmails: true })
              : Promise.resolve({ updatedCount: 0, orders: null as StoreOrder[] | null }),
            velocity.isConfigured()
              ? syncOrdersWithVelocity({ force: forceSync, sendEmails: true })
              : Promise.resolve({ updatedCount: 0, orders: null as StoreOrder[] | null }),
          ]);
          const combinedCount = (srRes.updatedCount || 0) + (velRes.updatedCount || 0);
          const fresh = await getOrdersAsync();
          return { updatedCount: combinedCount, orders: fresh };
        })(),
        new Promise<{ updatedCount: number; orders: StoreOrder[] | null }>((resolve) =>
          setTimeout(() => resolve({ updatedCount: 0, orders: null }), 4500)
        ),
      ]);
      syncedCount = syncOutcome.updatedCount;
      orders = syncOutcome.orders ?? (await getOrdersAsync());
    } else {
      orders = await getOrdersAsync();
    }

    const previewOrderId = req.nextUrl.searchParams.get("previewOrderId");
    if (previewOrderId) {
      const target = orders.find((o) => o.id === previewOrderId);
      if (!target) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }
      const kind = req.nextUrl.searchParams.get("kind") === "shipping" ? "shipping" : "confirmation";
      const preview =
        kind === "shipping"
          ? buildOrderShippingEmailData(target)
          : buildOrderConfirmationEmailData(target);
      return NextResponse.json({ success: true, preview, kind });
    }

    return NextResponse.json(
      {
        success: true,
        orders,
        count: orders.length,
        syncedCount,
        shiprocketConfigured: shiprocket.isConfigured(),
        velocityConfigured: velocity.isConfigured(),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Failed to fetch orders:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      contact,
      delivery,
      paymentMethod,
      items,
      subtotal,
      discount,
      total,
      discountCode,
      paymentDetails,
    } = body;

    const orderId = `LIM-ORD-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrder = await addOrderAsync({
      id: orderId,
      createdAt: new Date().toISOString(),
      channel: "Online Store",
      deliveryMethod: "Normal",
      referrer: "Instagram",
      customer: {
        firstName: delivery.firstName || "Customer",
        lastName: delivery.lastName || "",
        email: contact.email || "",
        phone: delivery.phone || "",
      },
      delivery: {
        country: delivery.country || "India",
        address: delivery.address || "",
        apartment: delivery.apartment || "",
        city: delivery.city || "",
        state: delivery.state || "",
        pinCode: delivery.pinCode || "",
      },
      payment: {
        method: paymentMethod || "razorpay",
        status: paymentDetails?.status || (paymentMethod === "razorpay" ? "Paid" : "Pending"),
        transactionId:
          paymentDetails?.transactionId ||
          (paymentMethod === "razorpay"
            ? `pay_rzp_${Math.random().toString(36).substring(2, 10)}`
            : undefined),
      },
      fulfillment: {
        status: "Unfulfilled",
      },
      items: (items || []).map((it: any) => ({
        id: it.id || `${it.productId}-${it.variantId}`,
        productId: it.productId || "sync-controller",
        title: it.title || "LightinMotion Product",
        variantId: it.variantId || "standard",
        variantName: it.variantName || "Standard",
        price: it.price || 0,
        compareAtPrice: it.compareAtPrice,
        image: it.image || "/logo.png",
        quantity: it.quantity || 1,
      })),
      subtotal: subtotal || total || 0,
      discount: discount || 0,
      discountCode: discountCode || undefined,
      shipping: 0,
      total: total || subtotal || 0,
    });

    if (discountCode) {
      await incrementDiscountUsageAsync(discountCode);
    }

    const carrierPayload = {
      orderId,
      orderDate: newOrder.createdAt,
      customer: newOrder.customer,
      delivery: newOrder.delivery,
      items: newOrder.items,
      paymentMethod: newOrder.payment.method,
      paymentStatus: newOrder.payment.status,
      subtotal: newOrder.subtotal,
      discount: newOrder.discount,
      shipping: newOrder.shipping,
      total: newOrder.total,
    };

    const shiprocketTask = async () => {
      try {
        return await shiprocket.createOrder(carrierPayload);
      } catch (e: any) {
        console.warn(`[SHIPROCKET AUTO-SYNC ERROR] [${orderId}]`, e);
        return { success: false, error: e?.message || "Shiprocket trigger error" } as Awaited<
          ReturnType<typeof shiprocket.createOrder>
        >;
      }
    };

    const velocityTask = async () => {
      if (!velocity.isConfigured()) {
        return { success: false, skipped: true as const };
      }
      try {
        return await velocity.createOrder(carrierPayload);
      } catch (e: any) {
        console.warn(`[VELOCITY AUTO-SYNC ERROR] [${orderId}]`, e);
        return { success: false, error: e?.message || "Velocity trigger error" } as Awaited<
          ReturnType<typeof velocity.createOrder>
        >;
      }
    };

    const emailTask = async () => {
      try {
        return await sendOrderInvoiceEmails(newOrder);
      } catch (emailErr) {
        console.warn(`[INVOICE EMAIL WARNING] [${orderId}]`, emailErr);
        const preview = buildOrderConfirmationEmailData(newOrder);
        return {
          customerEmailSent: false,
          adminEmailSent: false,
          provider: "none",
          subject: preview.subject,
          html: preview.html,
          error: (emailErr as Error)?.message,
        };
      }
    };

    const [srOutcome, velOutcome, emailSummary] = await Promise.all([
      shiprocketTask(),
      velocityTask(),
      emailTask(),
    ]);

    const srHasAwb = Boolean(srOutcome.success && srOutcome.awbCode);
    const velSuccess = Boolean(velOutcome.success && !("skipped" in velOutcome));
    const velData = velSuccess ? (velOutcome as Awaited<ReturnType<typeof velocity.createOrder>>) : null;
    const velHasAwb = Boolean(velData?.awbCode);

    const statusNotices = [
      srOutcome.success && (srOutcome.shipmentId || srOutcome.orderId)
        ? `Published instantly to Shiprocket (Order ID: ${srOutcome.orderId}, Shipment ID: ${srOutcome.shipmentId})`
        : srOutcome.error
          ? `Shiprocket auto-publish notice: ${srOutcome.error}`
          : null,
      velData && (velData.shipmentId || velData.orderId)
        ? `Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`
        : !("skipped" in velOutcome) && velOutcome.error
          ? `Velocity auto-publish notice: ${velOutcome.error}`
          : null,
    ].filter(Boolean);

    const activeAwb = srOutcome.awbCode || velData?.awbCode;
    const activeCarrier = srHasAwb
      ? "Shiprocket Logistics"
      : velHasAwb
        ? "Velocity Shipping"
        : undefined;

    let latestOrder =
      (await updateOrderStatusAsync(orderId, {
        ...(srOutcome.success && (srOutcome.shipmentId || srOutcome.orderId)
          ? {
              shiprocketOrderId: srOutcome.orderId,
              shiprocketShipmentId: srOutcome.shipmentId,
            }
          : {}),
        ...(velData && (velData.shipmentId || velData.orderId)
          ? {
              velocityOrderId: velData.orderId,
              velocityShipmentId: velData.shipmentId,
              velocityAwbCode: velData.awbCode,
              velocityWarehouseId: velData.warehouseId,
            }
          : {}),
        ...(activeAwb
          ? {
              fulfillment: {
                status: "In Transit" as const,
                trackingNumber: activeAwb,
                carrier: activeCarrier,
                fulfilledAt: new Date().toISOString(),
              },
              deliveryStatus: "In transit" as const,
            }
          : {}),
        ...(statusNotices.length > 0 ? { notes: statusNotices.join(" | ") } : {}),
      })) || newOrder;

    if (velData && (velData.shipmentId || velData.orderId)) {
      const loggedVel = await editOrderAsync(orderId, {
        timelineEvent: {
          message: `Published to Velocity Shipping (Order ID: ${velData.orderId || "-"}, Shipment ID: ${velData.shipmentId || "-"})`,
          detail: velData.awbCode ? `AWB: ${velData.awbCode}` : undefined,
          author: "Velocity Sync",
          type: "fulfillment",
        },
      }).catch(() => null);
      if (loggedVel?.order) latestOrder = loggedVel.order;
    } else if (!("skipped" in velOutcome) && velOutcome.error) {
      const loggedVelErr = await editOrderAsync(orderId, {
        timelineEvent: {
          message: `Velocity auto-publish notice: ${velOutcome.error}`,
          author: "Velocity Sync",
          type: "fulfillment",
        },
      }).catch(() => null);
      if (loggedVelErr?.order) latestOrder = loggedVelErr.order;
    }

    if (newOrder.customer?.email && newOrder.customer.email.includes("@")) {
      const custName = `${newOrder.customer.firstName} ${newOrder.customer.lastName || ""}`.trim();
      const logged = await editOrderAsync(orderId, {
        timelineEvent: {
          message: emailSummary.customerEmailSent
            ? `Order confirmation email was sent to ${custName} (${newOrder.customer.email}).`
            : `Order confirmation email failed for ${custName} (${newOrder.customer.email}).`,
          author: "Email Automation",
          type: "email",
          emailLog: {
            kind: "confirmation",
            subject: emailSummary.subject,
            to: newOrder.customer.email,
            status: emailSummary.customerEmailSent ? "Delivered" : "Failed",
            provider: emailSummary.provider,
            error: emailSummary.error,
            html: emailSummary.html,
          },
        },
      }).catch(() => null);
      if (logged?.order) {
        latestOrder = logged.order;
      }
    }

    return NextResponse.json({
      success: true,
      orderId,
      order: latestOrder,
      shiprocketPublished: Boolean(srOutcome?.success),
      shiprocketOrderId: srOutcome && "orderId" in srOutcome ? srOutcome.orderId : undefined,
      shiprocketShipmentId:
        srOutcome && "shipmentId" in srOutcome ? srOutcome.shipmentId : undefined,
      shiprocketError: srOutcome?.success ? undefined : srOutcome?.error,
      velocityPublished: Boolean(velOutcome?.success),
      velocityOrderId: velOutcome && "orderId" in velOutcome ? velOutcome.orderId : undefined,
      velocityShipmentId:
        velOutcome && "shipmentId" in velOutcome ? velOutcome.shipmentId : undefined,
      velocityError:
        velOutcome && !velOutcome.success && "error" in velOutcome
          ? velOutcome.error
          : undefined,
      customerEmailSent: emailSummary.customerEmailSent,
      adminEmailSent: emailSummary.adminEmailSent,
      message: "Order placed successfully! Order logged in Admin portal.",
    });
  } catch (error) {
    console.error("Order processing error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process order. Please try again." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      action,
      orderId,
      orderIds,
      fulfillmentStatus,
      deliveryStatus,
      paymentStatus,
      trackingNumber,
      carrier,
      notes,
    } = body;

    if (action === "cancel") {
      const targetIds: string[] = Array.isArray(orderIds)
        ? orderIds
        : orderId
          ? [String(orderId)]
          : [];

      if (targetIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "Select at least one order to cancel." },
          { status: 400 }
        );
      }

      const { cancelledOrders, orders } = await cancelOrdersAsync(targetIds);

      // Best-effort cancellation on Shiprocket & Velocity for orders pushed there
      const srIds = cancelledOrders
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      const velAwbs = cancelledOrders
        .map((o) => o.velocityAwbCode || (o.velocityOrderId ? o.fulfillment?.trackingNumber : undefined))
        .filter((a): a is string => Boolean(a));
      const velOrderIds = cancelledOrders
        .map((o) => o.velocityOrderId)
        .filter((id): id is string => Boolean(id));

      await Promise.all([
        srIds.length > 0 ? shiprocket.cancelOrder(srIds).catch(() => {}) : Promise.resolve(),
        velAwbs.length > 0 || velOrderIds.length > 0
          ? velocity.cancelOrder({ awbs: velAwbs, orderIds: velOrderIds }).catch(() => {})
          : Promise.resolve(),
      ]);

      return NextResponse.json({
        success: true,
        cancelledCount: cancelledOrders.length,
        orders,
      });
    }

    if (action === "delete") {
      const targetIds: string[] = Array.isArray(orderIds)
        ? orderIds
        : orderId
          ? [String(orderId)]
          : [];

      if (targetIds.length === 0) {
        return NextResponse.json(
          { success: false, error: "Select at least one order to delete." },
          { status: 400 }
        );
      }

      const { deletedOrders, orders } = await deleteOrdersAsync(targetIds);

      const activeDeleted = deletedOrders.filter((o) => !o.cancelled);
      const srIds = activeDeleted
        .map((o) => o.shiprocketOrderId)
        .filter((id): id is number => typeof id === "number" && id > 0);
      const velAwbs = activeDeleted
        .map((o) => o.velocityAwbCode || (o.velocityOrderId ? o.fulfillment?.trackingNumber : undefined))
        .filter((a): a is string => Boolean(a));
      const velOrderIds = activeDeleted
        .map((o) => o.velocityOrderId)
        .filter((id): id is string => Boolean(id));

      await Promise.all([
        srIds.length > 0 ? shiprocket.cancelOrder(srIds).catch(() => {}) : Promise.resolve(),
        velAwbs.length > 0 || velOrderIds.length > 0
          ? velocity.cancelOrder({ awbs: velAwbs, orderIds: velOrderIds }).catch(() => {})
          : Promise.resolve(),
      ]);

      return NextResponse.json({
        success: true,
        deletedCount: deletedOrders.length,
        orders,
      });
    }

    if (action === "sendInvoice" || action === "resendEmail") {
      if (!orderId) {
        return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
      }
      const allOrders = await getOrdersAsync();
      const targetOrder = allOrders.find((o) => o.id === orderId);
      if (!targetOrder) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }

      const emailKind: "confirmation" | "invoice" | "shipping" =
        body.kind === "shipping"
          ? "shipping"
          : body.kind === "confirmation"
            ? "confirmation"
            : "invoice";

      const emailRes =
        emailKind === "shipping"
          ? await sendOrderShippingUpdateEmail(targetOrder)
          : await sendOrderInvoiceToCustomer(targetOrder);

      const custName = `${targetOrder.customer.firstName} ${targetOrder.customer.lastName || ""}`.trim();
      const labelPrefix =
        emailKind === "shipping"
          ? "Shipping confirmation email"
          : emailKind === "confirmation"
            ? "Order confirmation email"
            : "Order invoice email";

      const latestResult = await editOrderAsync(orderId, {
        timelineEvent: {
          message: emailRes.delivered
            ? `${labelPrefix} was sent to ${custName} (${targetOrder.customer.email}).`
            : `${labelPrefix} failed for ${custName} (${targetOrder.customer.email}).`,
          author: "Email Automation",
          type: "email",
          emailLog: {
            kind: emailKind,
            subject: emailRes.subject,
            to: targetOrder.customer.email,
            status: emailRes.delivered ? "Delivered" : "Failed",
            provider: emailRes.provider,
            error: emailRes.error,
            html: emailRes.html,
          },
        },
      });

      return NextResponse.json({
        success: emailRes.delivered,
        delivered: emailRes.delivered,
        provider: emailRes.provider,
        error: emailRes.error,
        order: latestResult?.order || targetOrder,
        orders: latestResult?.orders,
      });
    }

    if (action === "syncShiprocket" || action === "syncVelocity" || action === "syncLogistics") {
      const [srSync, velSync] = await Promise.all([
        action === "syncVelocity"
          ? Promise.resolve({ updatedCount: 0 })
          : syncOrdersWithShiprocket({ force: true, sendEmails: true }),
        action === "syncShiprocket" && !velocity.isConfigured()
          ? Promise.resolve({ updatedCount: 0 })
          : syncOrdersWithVelocity({ force: true, sendEmails: true }),
      ]);
      const orders = await getOrdersAsync();

      return NextResponse.json({
        success: true,
        updatedCount: (srSync.updatedCount || 0) + (velSync.updatedCount || 0),
        shiprocketUpdatedCount: srSync.updatedCount || 0,
        velocityUpdatedCount: velSync.updatedCount || 0,
        orders,
      });
    }

    if (!orderId) {
      return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
    }

    if (action === "editOrder" || action === "addComment" || action === "restock" || action === "return") {
      const result = await editOrderAsync(orderId, {
        items: body.items,
        discount: body.discount,
        discountCode: body.discountCode,
        shipping: body.shipping,
        shippingLabel: body.shippingLabel,
        shippingFees: body.shippingFees,
        paidAmount: body.paidAmount,
        customer: body.customer,
        delivery: body.delivery,
        payment: body.payment,
        fulfillment: body.fulfillment,
        deliveryStatus: body.deliveryStatus,
        deliveryMethod: body.deliveryMethod,
        notes: body.notes,
        tags: body.tags,
        reason: body.reason,
        timelineEvent: body.timelineEvent,
      });

      if (!result) {
        return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
      }

      let finalResult = result;
      let shiprocketSync:
        | { attempted: boolean; synced: boolean; error?: string }
        | undefined;
      let velocitySync:
        | { attempted: boolean; synced: boolean; error?: string }
        | undefined;

      const hasOrderFieldChanges =
        body.items !== undefined ||
        body.discount !== undefined ||
        body.shipping !== undefined ||
        body.shippingFees !== undefined ||
        body.customer !== undefined ||
        body.delivery !== undefined ||
        body.payment !== undefined;

      const syncTarget = body.syncTarget as "shiprocket" | "velocity" | undefined;
      const shouldSyncShiprocket =
        action === "editOrder" &&
        hasOrderFieldChanges &&
        Boolean(result.order.shiprocketOrderId) &&
        !result.order.cancelled &&
        (!syncTarget || syncTarget === "shiprocket");
      const shouldSyncVelocity =
        action === "editOrder" &&
        hasOrderFieldChanges &&
        Boolean(result.order.velocityOrderId) &&
        !result.order.cancelled &&
        (!syncTarget || syncTarget === "velocity");

      if (shouldSyncShiprocket || shouldSyncVelocity) {
        const orderPayload = {
          orderId: result.order.id,
          orderDate: result.order.createdAt,
          customer: result.order.customer,
          delivery: result.order.delivery,
          items: result.order.items,
          paymentMethod: result.order.payment.method,
          paymentStatus: result.order.payment.status,
          subtotal: result.order.subtotal,
          discount: result.order.discount,
          shipping: result.order.shipping,
          total: result.order.total,
        };

        const [srUpdate, velUpdate] = await Promise.all([
          shouldSyncShiprocket ? shiprocket.updateOrder(orderPayload) : Promise.resolve(null),
          shouldSyncVelocity
            ? velocity.updateOrder(orderPayload, result.order.velocityOrderId)
            : Promise.resolve(null),
        ]);

        if (srUpdate) {
          shiprocketSync = {
            attempted: true,
            synced: srUpdate.success,
            error: srUpdate.error,
          };
          const loggedSync = await editOrderAsync(orderId, {
            timelineEvent: {
              message: srUpdate.success
                ? `Synced updated order total (₹${result.order.total.toLocaleString("en-IN")}) and details to Shiprocket (#${result.order.shiprocketOrderId}).`
                : `Saved in store, but Shiprocket update returned: ${srUpdate.error || "Unable to update"}`,
              author: "Shiprocket Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
          if (loggedSync) {
            finalResult = loggedSync;
          }
        }

        if (velUpdate) {
          velocitySync = {
            attempted: true,
            synced: velUpdate.success,
            error: velUpdate.error,
          };
          const loggedVel = await editOrderAsync(orderId, {
            timelineEvent: {
              message: velUpdate.success
                ? `Synced updated order total (₹${result.order.total.toLocaleString("en-IN")}) and details to Velocity (#${result.order.velocityOrderId}).`
                : `Saved in store, but Velocity update returned: ${velUpdate.error || "Unable to update"}`,
              author: "Velocity Sync",
              type: "fulfillment",
            },
          }).catch(() => null);
          if (loggedVel) {
            finalResult = loggedVel;
          }
        }
      }

      return NextResponse.json({
        success: true,
        order: finalResult.order,
        orders: finalResult.orders,
        shiprocketSync,
        velocitySync,
      });
    }

    const updated = await updateOrderStatusAsync(orderId, {
      fulfillment: fulfillmentStatus
        ? {
            status: fulfillmentStatus,
            trackingNumber: trackingNumber || undefined,
            carrier: carrier || undefined,
            fulfilledAt:
              fulfillmentStatus === "Fulfilled" || fulfillmentStatus === "Delivered"
                ? new Date().toISOString()
                : undefined,
          }
        : undefined,
      deliveryStatus:
        deliveryStatus !== undefined
          ? deliveryStatus
          : fulfillmentStatus === "Fulfilled"
            ? "Tracking added"
            : fulfillmentStatus === "Delivered"
              ? "Delivered"
              : undefined,
      payment: paymentStatus ? { status: paymentStatus, method: "razorpay" } : undefined,
      notes,
    });

    if (!updated) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }

    let finalOrder = updated;
    let emailNotification: { delivered: boolean; provider: string; error?: string } | undefined;
    if (
      body.notifyCustomer !== false &&
      (fulfillmentStatus === "Fulfilled" ||
        fulfillmentStatus === "In Transit" ||
        fulfillmentStatus === "Delivered" ||
        Boolean(trackingNumber))
    ) {
      const shipMail = await sendOrderShippingUpdateEmail(updated);
      emailNotification = {
        delivered: shipMail.delivered,
        provider: shipMail.provider,
        error: shipMail.error,
      };
      if (updated.customer?.email) {
        const custName = `${updated.customer.firstName} ${updated.customer.lastName || ""}`.trim();
        const logged = await editOrderAsync(orderId, {
          timelineEvent: {
            message: shipMail.delivered
              ? `Shipping confirmation email was sent to ${custName} (${updated.customer.email}).`
              : `Shipping confirmation email failed for ${custName} (${updated.customer.email}).`,
            author: "Email Automation",
            type: "email",
            emailLog: {
              kind: "shipping",
              subject: shipMail.subject,
              to: updated.customer.email,
              status: shipMail.delivered ? "Delivered" : "Failed",
              provider: shipMail.provider,
              error: shipMail.error,
              html: shipMail.html,
            },
          },
        }).catch(() => null);
        if (logged?.order) {
          finalOrder = logged.order;
        }
      }
    }

    return NextResponse.json({ success: true, order: finalOrder, emailNotification });
  } catch (error) {
    console.error("Failed to update order:", error);
    return NextResponse.json({ success: false, error: "Failed to update order" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (body.clear === true) {
      await clearAllOrdersAsync();
      return NextResponse.json({ success: true, count: 0, orders: [] });
    }
    if (Array.isArray(body.orders)) {
      const synced = await syncOrdersAsync(body.orders);
      return NextResponse.json({ success: true, count: synced.length, orders: synced });
    }
    return NextResponse.json({ success: false, error: "Invalid orders payload" }, { status: 400 });
  } catch (error) {
    console.error("Failed to sync orders:", error);
    return NextResponse.json({ success: false, error: "Failed to sync orders" }, { status: 500 });
  }
}
