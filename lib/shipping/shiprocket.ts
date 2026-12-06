import type {
  PincodeServiceabilityRequest,
  ServiceabilityResponse,
  TrackingData,
} from "./types";

/**
 * Server-side Shipping & Fulfilment architecture using Shiprocket API.
 * All operations execute server-side; API tokens are securely managed.
 */
class ShiprocketClient {
  private cachedToken: string | null = null;
  private tokenExpiry: number = 0;
  private cachedPickupLocation: string | null = null;
  private pickupExpiry: number = 0;

  isConfigured(): boolean {
    const hasToken =
      Boolean(process.env.SHIPROCKET_TOKEN) &&
      !process.env.SHIPROCKET_TOKEN!.startsWith("placeholder");
    const hasLogin =
      Boolean(process.env.SHIPROCKET_EMAIL) &&
      Boolean(process.env.SHIPROCKET_PASSWORD) &&
      !process.env.SHIPROCKET_EMAIL!.includes("placeholder") &&
      !process.env.SHIPROCKET_PASSWORD!.includes("placeholder");
    return hasToken || hasLogin;
  }

  private async getAuthToken(forceRefresh = false): Promise<string> {
    if (
      !forceRefresh &&
      process.env.SHIPROCKET_TOKEN &&
      !process.env.SHIPROCKET_TOKEN.startsWith("placeholder")
    ) {
      return process.env.SHIPROCKET_TOKEN;
    }

    const now = Date.now();
    if (!forceRefresh && this.cachedToken && this.tokenExpiry > now) {
      return this.cachedToken;
    }

    const email = process.env.SHIPROCKET_EMAIL;
    const password = process.env.SHIPROCKET_PASSWORD;

    if (
      !email ||
      !password ||
      email.includes("placeholder") ||
      password.includes("placeholder")
    ) {
      return "dev_mock_shiprocket_token";
    }

    const response = await fetch(
      "https://apiv2.shiprocket.in/v1/external/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      }
    );

    if (!response.ok) {
      throw new Error(
        `Shiprocket authentication failed with status ${response.status}`
      );
    }

    const data = (await response.json()) as { token?: string };
    const token = data.token || "dev_mock_shiprocket_token";
    this.cachedToken = token;
    this.tokenExpiry = now + 23 * 60 * 60 * 1000;
    return token;
  }

  private async getPrimaryPickupLocation(token: string, explicitLocation?: string): Promise<string> {
    if (explicitLocation?.trim()) return explicitLocation.trim();
    if (process.env.SHIPROCKET_PICKUP_LOCATION?.trim()) {
      return process.env.SHIPROCKET_PICKUP_LOCATION.trim();
    }

    const now = Date.now();
    if (this.cachedPickupLocation && this.pickupExpiry > now) {
      return this.cachedPickupLocation;
    }

    try {
      const res = await fetch(
        "https://apiv2.shiprocket.in/v1/external/settings/company/pickup",
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) {
        const json = await res.json();
        const addresses: Array<{
          pickup_location?: string;
          is_primary_location?: number;
          status?: number;
        }> = json?.data?.shipping_address || [];
        const primary =
          addresses.find((a) => Number(a.is_primary_location) === 1 && a.pickup_location) ||
          addresses.find((a) => Number(a.status) === 2 && a.pickup_location) ||
          addresses.find((a) => Boolean(a.pickup_location));
        if (primary?.pickup_location) {
          this.cachedPickupLocation = primary.pickup_location;
          this.pickupExpiry = now + 30 * 60 * 1000;
          return primary.pickup_location;
        }
      }
    } catch {
      // ignore pickup lookup failure and use fallback
    }

    return "Primary";
  }

  async checkServiceability(
    params: PincodeServiceabilityRequest
  ): Promise<ServiceabilityResponse> {
    const token = await this.getAuthToken();
    const query = new URLSearchParams({
      pickup_postcode: params.pickupPincode,
      delivery_postcode: params.deliveryPincode,
      weight: params.weightInKg.toString(),
      cod: params.isCod ? "1" : "0",
    });

    const response = await fetch(
      `https://apiv2.shiprocket.in/v1/external/courier/serviceability/?${query.toString()}`,
      {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      return { serviceable: false, couriers: [] };
    }

    const data = await response.json();
    const availableCouriers = data?.data?.available_courier_companies ?? [];

    return {
      serviceable: availableCouriers.length > 0,
      couriers: availableCouriers.map(
        (c: {
          courier_company_id: number;
          courier_name: string;
          etd: string;
          rate: number;
          rating: number;
        }) => ({
          courierId: c.courier_company_id,
          courierName: c.courier_name,
          estimatedDeliveryDays: c.etd,
          rate: c.rate,
          rating: c.rating,
        })
      ),
    };
  }

  async getTrackingByAWB(awb: string): Promise<TrackingData> {
    const token = await this.getAuthToken();
    const response = await fetch(
      `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${awb}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      throw new Error(`Shiprocket tracking failed for AWB ${awb}`);
    }

    const data = await response.json();
    return {
      awb,
      currentStatus: data?.tracking_data?.track_status_title ?? "In Transit",
      trackingUrl: `https://shiprocket.co/tracking/${awb}`,
    };
  }

  private async buildAdhocOrderPayload(
    token: string,
    order: {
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
    }
  ) {
    const baseDate = order.orderDate ? new Date(order.orderDate) : new Date();
    const safeDate = Number.isNaN(baseDate.getTime()) ? new Date() : baseDate;
    const istParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(safeDate);
    const getPart = (t: string) => istParts.find((p) => p.type === t)?.value || "00";
    const formattedDate = `${getPart("year")}-${getPart("month")}-${getPart("day")} ${getPart("hour")}:${getPart("minute")}`;

    const pickupLocation = await this.getPrimaryPickupLocation(token, order.pickupLocation);
    const phoneDigits = String(order.customer.phone || "").replace(/\D/g, "");
    const cleanPhone = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : "8351042099";
    const pinDigits = String(order.delivery.pinCode || "").replace(/\D/g, "").slice(0, 6);
    const fullAddress = [order.delivery.address, order.delivery.apartment]
      .map((s) => (s || "").trim())
      .filter(Boolean)
      .join(", ");

    const orderItems = (
      order.items && order.items.length > 0
        ? order.items
        : [
            {
              title: "LightinMotion Hardware",
              productId: "lim",
              quantity: 1,
              price: order.total || 1,
            },
          ]
    ).map((it, idx) => ({
      name: it.variantName ? `${it.title} (${it.variantName})` : it.title || "LightinMotion Hardware",
      sku: `${it.productId || "lim"}-${idx + 1}`,
      units: Math.max(1, Number(it.quantity) || 1),
      selling_price: Math.max(1, Number(it.price) || 1),
      discount: 0,
      tax: 0,
    }));

    const itemsSubtotal = orderItems.reduce(
      (acc, it) => acc + it.selling_price * it.units,
      0
    );

    const effectivePaymentMethod =
      order.paymentStatus === "Paid"
        ? "Prepaid"
        : order.paymentMethod === "cod"
          ? "COD"
          : "Prepaid";

    return {
      order_id: order.orderId,
      order_date: formattedDate,
      pickup_location: pickupLocation,
      billing_customer_name: (order.customer.firstName || "Customer").trim(),
      billing_last_name: (order.customer.lastName || ".").trim() || ".",
      billing_address: fullAddress || "Address Provided",
      billing_city: (order.delivery.city || "India").trim(),
      billing_pincode: pinDigits || "110001",
      billing_state: (order.delivery.state || "Delhi").trim(),
      billing_country: order.delivery.country || "India",
      billing_email: (order.customer.email || "lightinmotion34@gmail.com").trim(),
      billing_phone: cleanPhone,
      shipping_is_billing: true,
      order_items: orderItems,
      payment_method: effectivePaymentMethod,
      shipping_charges: Math.max(0, Number(order.shipping || 0)),
      total_discount: Math.max(0, Number(order.discount || 0)),
      sub_total: Math.max(1, Number(order.subtotal || itemsSubtotal || order.total || 1)),
      length: 25,
      breadth: 15,
      height: 5,
      weight: 0.5,
    };
  }

  async createOrder(order: {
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
  }): Promise<{
    success: boolean;
    orderId?: number;
    shipmentId?: number;
    status?: string;
    awbCode?: string;
    error?: string;
  }> {
    try {
      let token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return {
          success: false,
          error: "Shiprocket credentials missing (set SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD in Vercel).",
        };
      }

      const payload = await this.buildAdhocOrderPayload(token, order);

      const postOrder = async (authToken: string) =>
        fetch("https://apiv2.shiprocket.in/v1/external/orders/create/adhoc", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        });

      let response = await postOrder(token);
      if (response.status === 401) {
        token = await this.getAuthToken(true);
        if (!token.startsWith("dev_mock")) {
          response = await postOrder(token);
        }
      }

      const data = await response.json();
      if (!response.ok || !data.order_id) {
        return {
          success: false,
          error: data?.message || JSON.stringify(data) || "Failed to create order on Shiprocket",
        };
      }

      return {
        success: true,
        orderId: data.order_id,
        shipmentId: data.shipment_id,
        status: data.status,
        awbCode: data.awb_code || undefined,
      };
    } catch (err: any) {
      console.error("[SHIPROCKET CREATE ORDER ERROR]", err);
      return { success: false, error: err?.message || "Shiprocket network error" };
    }
  }

  async updateOrder(order: {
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
  }): Promise<{
    success: boolean;
    orderId?: number;
    shipmentId?: number;
    error?: string;
  }> {
    try {
      let token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return {
          success: false,
          error: "Shiprocket credentials missing.",
        };
      }

      const payload = await this.buildAdhocOrderPayload(token, order);

      const postUpdate = async (authToken: string) =>
        fetch("https://apiv2.shiprocket.in/v1/external/orders/update/adhoc", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(payload),
        });

      let response = await postUpdate(token);
      if (response.status === 401) {
        token = await this.getAuthToken(true);
        if (!token.startsWith("dev_mock")) {
          response = await postUpdate(token);
        }
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok || data?.status === false || data?.status_code >= 400) {
        return {
          success: false,
          error: data?.message || JSON.stringify(data) || `Shiprocket update failed (${response.status})`,
        };
      }

      return {
        success: true,
        orderId: data.order_id,
        shipmentId: data.shipment_id,
      };
    } catch (err: any) {
      console.error("[SHIPROCKET UPDATE ORDER ERROR]", err);
      return { success: false, error: err?.message || "Shiprocket update network error" };
    }
  }

  async cancelOrder(shiprocketOrderIds: number[]): Promise<{ success: boolean; error?: string }> {
    const cleanIds = shiprocketOrderIds.filter((id) => Number.isFinite(id) && id > 0);
    if (cleanIds.length === 0) return { success: true };

    try {
      let token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return { success: false, error: "Shiprocket credentials missing" };
      }

      const sendCancel = (authToken: string) =>
        fetch("https://apiv2.shiprocket.in/v1/external/orders/cancel", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ ids: cleanIds }),
        });

      let res = await sendCancel(token);
      if (res.status === 401) {
        token = await this.getAuthToken(true);
        if (!token.startsWith("dev_mock")) {
          res = await sendCancel(token);
        }
      }

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        return { success: false, error: txt || `Shiprocket cancel failed (${res.status})` };
      }
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || "Shiprocket cancel error" };
    }
  }

  private pickActiveShipment(orderData: any) {
    const rawShipments = orderData?.shipments;
    const list: any[] = Array.isArray(rawShipments)
      ? rawShipments
      : rawShipments && typeof rawShipments === "object"
        ? [rawShipments]
        : [];

    if (list.length === 0) return null;

    const withAwbNotCancelled = list.find(
      (s) =>
        (s?.awb || s?.awb_code) &&
        !String(s?.status || "").toUpperCase().includes("CANCEL")
    );
    if (withAwbNotCancelled) return withAwbNotCancelled;

    const notCancelled = list.find(
      (s) => !String(s?.status || "").toUpperCase().includes("CANCEL")
    );
    return notCancelled || list[list.length - 1];
  }

  async listRecentOrders(perPage = 50): Promise<
    Array<{
      shiprocketOrderId: number;
      shipmentId?: number;
      channelOrderId: string;
      status?: string;
      awbCode?: string;
      courierName?: string;
    }>
  > {
    try {
      let token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return [];
      }

      const fetchList = (authToken: string) =>
        fetch(
          `https://apiv2.shiprocket.in/v1/external/orders?per_page=${perPage}&sort=DESC`,
          { headers: { Authorization: `Bearer ${authToken}` } }
        );

      let res = await fetchList(token);
      if (res.status === 401) {
        token = await this.getAuthToken(true);
        if (!token.startsWith("dev_mock")) {
          res = await fetchList(token);
        }
      }

      if (!res.ok) return [];
      const json = await res.json();
      const rows: any[] = Array.isArray(json?.data) ? json.data : [];

      return rows
        .map((row) => {
          const ship = this.pickActiveShipment(row);
          const awbCode =
            String(ship?.awb || ship?.awb_code || row?.awb_code || "").trim() ||
            undefined;
          const courierName =
            String(
              ship?.courier || ship?.courier_name || row?.courier_name || ""
            ).trim() || undefined;
          const status =
            String(row?.status || ship?.status || "").trim() || undefined;
          const channelOrderId = String(row?.channel_order_id || "").trim();

          return {
            shiprocketOrderId: Number(row?.id || 0),
            shipmentId: ship?.id ? Number(ship.id) : undefined,
            channelOrderId,
            status,
            awbCode,
            courierName,
          };
        })
        .filter((r) => r.shiprocketOrderId > 0 && Boolean(r.channelOrderId));
    } catch {
      return [];
    }
  }

  async getOrderStatus(shiprocketOrderId: number): Promise<{
    success: boolean;
    shipmentId?: number;
    status?: string;
    awbCode?: string;
    courierName?: string;
  }> {
    try {
      let token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return { success: false };
      }

      const fetchOrder = (authToken: string) =>
        fetch(`https://apiv2.shiprocket.in/v1/external/orders/show/${shiprocketOrderId}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });

      let res = await fetchOrder(token);
      if (res.status === 401) {
        token = await this.getAuthToken(true);
        if (!token.startsWith("dev_mock")) {
          res = await fetchOrder(token);
        }
      }

      if (!res.ok) return { success: false };
      const json = await res.json();
      const orderData = json?.data;
      const ship = this.pickActiveShipment(orderData);
      return {
        success: true,
        shipmentId: ship?.id ? Number(ship.id) : undefined,
        status: String(ship?.status || orderData?.status || "").trim() || undefined,
        awbCode:
          String(ship?.awb || ship?.awb_code || orderData?.awb_code || "").trim() ||
          undefined,
        courierName:
          String(
            ship?.courier || ship?.courier_name || orderData?.courier_name || ""
          ).trim() || undefined,
      };
    } catch {
      return { success: false };
    }
  }
}

export const shiprocket = new ShiprocketClient();
