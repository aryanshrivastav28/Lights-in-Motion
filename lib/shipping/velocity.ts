/**
 * Server-side Shipping & Fulfilment integration using Velocity Shipping (shazam.velocity.in).
 * Mirrors Shiprocket features so both logistics platforms stay in live two-way sync.
 */

const VELOCITY_API_BASE = "https://shazam.velocity.in/custom/api/v1";

function extractVelocityError(data: any, fallback: string): string {
  const msg =
    data?.meta?.message ||
    data?.message ||
    data?.error ||
    (Array.isArray(data?.errors) ? data.errors.join(", ") : undefined);
  if (typeof msg === "string" && msg.trim()) {
    return msg.trim();
  }
  const serialized = data && typeof data === "object" && Object.keys(data).length > 0 ? JSON.stringify(data) : "";
  return serialized || fallback;
}

export interface VelocityOrderInput {
  orderId: string;
  orderDate?: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  delivery: {
    address: string;
    apartment?: string;
    city: string;
    state: string;
    pinCode: string;
    country?: string;
  };
  items: Array<{
    title: string;
    productId: string;
    variantName?: string;
    sku?: string;
    quantity: number;
    price: number;
  }>;
  paymentMethod: "razorpay" | "cod";
  paymentStatus?: "Paid" | "Pending" | "Refunded";
  subtotal: number;
  discount?: number;
  shipping?: number;
  total: number;
  pickupLocation?: string;
  warehouseId?: string;
}

class VelocityClient {
  private getApiToken(): string | null {
    const raw =
      process.env.VELOCITY_API_TOKEN ||
      process.env.VELOCITY_API_KEY ||
      "";
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("placeholder")) {
      return null;
    }
    return trimmed;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiToken());
  }

  private async request(
    endpointPath: string,
    init: { method?: "GET" | "POST" | "PUT"; body?: unknown } = {}
  ): Promise<Response> {
    const token = this.getApiToken();
    if (!token) {
      throw new Error(
        "Velocity credentials missing (set VELOCITY_API_TOKEN in Vercel Environment Variables)."
      );
    }

    const url = `${VELOCITY_API_BASE}${endpointPath}`;
    const send = (authHeader: string) =>
      fetch(url, {
        method: init.method || "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authHeader,
        },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      });

    // Try Bearer <token> first; fallback to raw <token> if Velocity expects plain header token
    const bearerHeader = token.toLowerCase().startsWith("bearer ")
      ? token
      : `Bearer ${token}`;
    let response = await send(bearerHeader);
    if ((response.status === 401 || response.status === 403) && !token.toLowerCase().startsWith("bearer ")) {
      response = await send(token);
    }
    return response;
  }

  private formatIstDate(iso?: string): string {
    const baseDate = iso ? new Date(iso) : new Date();
    const safeDate = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(safeDate);
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
    return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
  }

  private normalizeOrderInputs(order: VelocityOrderInput) {
    const phoneDigits = String(order.customer.phone || "").replace(/\D/g, "");
    const cleanPhone = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : "8351042099";
    const pinDigits = String(order.delivery.pinCode || "").replace(/\D/g, "").slice(0, 6);
    const fullName = `${order.customer.firstName || "Customer"} ${order.customer.lastName || ""}`.trim();
    const fullAddress = [order.delivery.address, order.delivery.apartment]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(", ");

    const rawItems =
      order.items && order.items.length > 0
        ? order.items
        : [
            {
              title: "LightinMotion Hardware",
              productId: "lim",
              quantity: 1,
              price: order.total || 1,
            },
          ];

    const orderItems = rawItems.map((it, idx) => ({
      name: it.variantName ? `${it.title} (${it.variantName})` : it.title || "LightinMotion Hardware",
      sku: it.sku || `${it.productId || "lim"}-${idx + 1}`,
      units: Math.max(1, Number(it.quantity) || 1),
      selling_price: Math.max(1, Number(it.price) || 1),
    }));

    const itemsSubtotal = orderItems.reduce(
      (acc, it) => acc + it.selling_price * it.units,
      0
    );

    const isPrepaid =
      order.paymentStatus === "Paid" || order.paymentMethod !== "cod";
    const effectiveTotal = Math.max(1, Number(order.total || itemsSubtotal || 1));

    return {
      cleanPhone,
      pinDigits: pinDigits || "110001",
      fullName: fullName || "Customer",
      fullAddress: fullAddress || "Address Provided",
      orderItems,
      itemsSubtotal,
      isPrepaid,
      effectiveTotal,
    };
  }

  async createOrder(order: VelocityOrderInput): Promise<{
    success: boolean;
    orderId?: string;
    shipmentId?: string;
    awbCode?: string;
    warehouseId?: string;
    status?: string;
    error?: string;
  }> {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          error: "Velocity credentials missing (set VELOCITY_API_TOKEN in Vercel).",
        };
      }

      const norm = this.normalizeOrderInputs(order);
      const warehouseId = (
        order.warehouseId ||
        process.env.VELOCITY_WAREHOUSE_ID ||
        ""
      ).trim();
      const pickupLocation = (
        order.pickupLocation ||
        process.env.VELOCITY_PICKUP_LOCATION ||
        ""
      ).trim();

      const payload: Record<string, unknown> = {
        order_id: order.orderId,
        order_date: this.formatIstDate(order.orderDate),
        billing_customer_name: (order.customer.firstName || "Customer").trim(),
        billing_last_name: (order.customer.lastName || ".").trim() || ".",
        billing_address: norm.fullAddress,
        billing_city: (order.delivery.city || "India").trim(),
        billing_pincode: norm.pinDigits,
        billing_state: (order.delivery.state || "Delhi").trim(),
        billing_country: order.delivery.country || "India",
        billing_email: (order.customer.email || "lightinmotion34@gmail.com").trim(),
        billing_phone: norm.cleanPhone,
        shipping_is_billing: true,
        print_label: true,
        order_items: norm.orderItems,
        payment_method: norm.isPrepaid ? "Prepaid" : "COD",
        sub_total: Math.max(1, Number(order.subtotal || norm.itemsSubtotal || norm.effectiveTotal)),
        cod_collectible: norm.isPrepaid ? 0 : norm.effectiveTotal,
        shipping_charges: Math.max(0, Number(order.shipping || 0)),
        total_discount: Math.max(0, Number(order.discount || 0)),
        length: 19,
        breadth: 15,
        height: 5,
        weight: 0.5,
      };

      if (warehouseId) payload.warehouse_id = warehouseId;
      if (pickupLocation) payload.pickup_location = pickupLocation;

      const response = await this.request("/forward-order", {
        method: "POST",
        body: payload,
      });

      const data = await response.json().catch(() => ({}));
      const p = data?.payload || data?.data || data;
      const velocityOrderId = String(p?.order_id || "").trim() || undefined;
      const shipmentId = String(p?.shipment_id || "").trim() || undefined;
      const awbCode =
        String(p?.awb_number || p?.awb_code || p?.awb || p?.tracking_number || "").trim() ||
        undefined;

      if (!response.ok || data?.status === 0 || data?.status === false || data?.meta?.success === false || (!velocityOrderId && !shipmentId)) {
        return {
          success: false,
          error: extractVelocityError(data, `Failed to create order on Velocity (${response.status})`),
        };
      }

      return {
        success: true,
        orderId: velocityOrderId,
        shipmentId,
        awbCode,
        warehouseId: warehouseId || undefined,
        status: awbCode ? "Booked" : "Created",
      };
    } catch (err: any) {
      console.error("[VELOCITY CREATE ORDER ERROR]", err);
      return { success: false, error: err?.message || "Velocity network error" };
    }
  }

  async updateOrder(
    order: VelocityOrderInput,
    velocityOrderId?: string
  ): Promise<{
    success: boolean;
    orderId?: string;
    error?: string;
  }> {
    try {
      if (!this.isConfigured()) {
        return { success: false, error: "Velocity credentials missing." };
      }

      const norm = this.normalizeOrderInputs(order);
      const warehouseId = (
        order.warehouseId ||
        process.env.VELOCITY_WAREHOUSE_ID ||
        ""
      ).trim();

      const targetOrderId = (velocityOrderId || order.orderId).trim();
      const baseOrderUpdate: Record<string, unknown> = {
        payment_status: norm.isPrepaid ? "paid" : "unpaid",
        cod_amount: norm.isPrepaid ? 0 : norm.effectiveTotal,
        shipping_address: {
          name: norm.fullName,
          phone: norm.cleanPhone,
          email: (order.customer.email || "lightinmotion34@gmail.com").trim(),
          address: norm.fullAddress,
          city: (order.delivery.city || "India").trim(),
          state: (order.delivery.state || "Delhi").trim(),
          country: order.delivery.country || "India",
          zip: norm.pinDigits,
        },
      };

      if (warehouseId) {
        baseOrderUpdate.warehouse_id = warehouseId;
      }

      const fullPayload = {
        order_id: targetOrderId,
        order: {
          ...baseOrderUpdate,
          order_items_attributes: norm.orderItems.map((it) => ({
            name: it.name,
            sku: it.sku,
            quantity: it.units,
            price: it.selling_price,
          })),
        },
      };

      let response = await this.request("/order", {
        method: "PUT",
        body: fullPayload,
      });
      let data = await response.json().catch(() => ({}));

      // If Velocity rejects line-item edits (e.g. missing internal item id or already manifested), retry address/payment update
      if (!response.ok || data?.status === 0 || data?.status === false) {
        const retryRes = await this.request("/order", {
          method: "PUT",
          body: { order_id: targetOrderId, order: baseOrderUpdate },
        });
        const retryData = await retryRes.json().catch(() => ({}));
        if (retryRes.ok && retryData?.status !== 0 && retryData?.status !== false) {
          return {
            success: true,
            orderId: String(retryData?.payload?.order_id || targetOrderId),
          };
        }
        response = retryRes;
        data = retryData;
      }

      if (!response.ok || data?.status === 0 || data?.status === false || data?.meta?.success === false) {
        return {
          success: false,
          error: extractVelocityError(data, `Velocity update failed (${response.status})`),
        };
      }

      return {
        success: true,
        orderId: String(data?.payload?.order_id || targetOrderId),
      };
    } catch (err: any) {
      console.error("[VELOCITY UPDATE ORDER ERROR]", err);
      return { success: false, error: err?.message || "Velocity update network error" };
    }
  }

  async cancelOrder(params: {
    awbs?: string[];
    orderIds?: string[];
  }): Promise<{ success: boolean; error?: string }> {
    const cleanAwbs = Array.from(
      new Set((params.awbs || []).map((a) => String(a || "").trim()).filter(Boolean))
    );
    const cleanOrderIds = Array.from(
      new Set((params.orderIds || []).map((id) => String(id || "").trim()).filter(Boolean))
    );

    if (cleanAwbs.length === 0 && cleanOrderIds.length === 0) {
      return { success: true };
    }
    if (!this.isConfigured()) {
      return { success: false, error: "Velocity credentials missing" };
    }

    try {
      const errors: string[] = [];

      if (cleanAwbs.length > 0) {
        for (let i = 0; i < cleanAwbs.length; i += 50) {
          const batch = cleanAwbs.slice(i, i + 50);
          const res = await this.request("/cancel-order", {
            method: "POST",
            body: { awbs: batch },
          });
          if (!res.ok) {
            const txt = await res.text().catch(() => "");
            errors.push(txt || `Velocity cancel failed (${res.status})`);
          }
        }
      } else if (cleanOrderIds.length > 0) {
        const res = await this.request("/cancel-order", {
          method: "POST",
          body: { order_ids: cleanOrderIds, order_id: cleanOrderIds[0] },
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => "");
          errors.push(txt || `Velocity order cancel returned ${res.status}`);
        }
      }

      if (errors.length > 0) {
        return { success: false, error: errors.join("; ") };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "Velocity cancel error" };
    }
  }

  async trackAwbs(awbs: string[]): Promise<
    Array<{
      awbCode: string;
      status?: string;
      subStatus?: string;
      courierName?: string;
      orderId?: string;
      shipmentId?: string;
    }>
  > {
    const cleanAwbs = Array.from(
      new Set(awbs.map((a) => String(a || "").trim()).filter(Boolean))
    );
    if (cleanAwbs.length === 0 || !this.isConfigured()) {
      return [];
    }

    const results: Array<{
      awbCode: string;
      status?: string;
      subStatus?: string;
      courierName?: string;
      orderId?: string;
      shipmentId?: string;
    }> = [];

    try {
      for (let i = 0; i < cleanAwbs.length; i += 50) {
        const batch = cleanAwbs.slice(i, i + 50);
        const res = await this.request("/order-tracking", {
          method: "POST",
          body: { awbs: batch },
        });
        if (!res.ok) continue;

        const json = await res.json().catch(() => null);
        const payload = json?.payload ?? json?.data ?? json;

        const rows: any[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : payload && typeof payload === "object"
              ? Object.entries(payload).map(([k, v]) =>
                  typeof v === "object" && v !== null ? { awb: k, ...(v as object) } : { awb: k }
                )
              : [];

        for (const row of rows) {
          const awbCode = String(
            row?.awb || row?.awb_number || row?.tracking_number || ""
          ).trim();
          if (!awbCode) continue;

          results.push({
            awbCode,
            status:
              String(row?.status || row?.current_status || row?.shipment_status || "").trim() ||
              undefined,
            subStatus: String(row?.sub_status || "").trim() || undefined,
            courierName:
              String(row?.carrier_name || row?.courier_name || row?.courier || "").trim() ||
              undefined,
            orderId: String(row?.order_id || "").trim() || undefined,
            shipmentId: String(row?.shipment_id || "").trim() || undefined,
          });
        }
      }
    } catch (err) {
      console.warn("[VELOCITY TRACKING ERROR]", err);
    }

    return results;
  }
}

export const velocity = new VelocityClient();
