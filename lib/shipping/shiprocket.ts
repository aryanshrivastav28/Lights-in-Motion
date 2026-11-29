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

  private async getAuthToken(): Promise<string> {
    if (
      process.env.SHIPROCKET_TOKEN &&
      !process.env.SHIPROCKET_TOKEN.startsWith("placeholder")
    ) {
      return process.env.SHIPROCKET_TOKEN;
    }

    const now = Date.now();
    if (this.cachedToken && this.tokenExpiry > now) {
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
    subtotal: number;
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
      const token = await this.getAuthToken();
      if (!token || token.startsWith("dev_mock")) {
        return { success: false, error: "Shiprocket credentials missing or invalid in environment." };
      }

      // Format date: YYYY-MM-DD HH:mm
      const now = new Date();
      const pad = (n: number) => n.toString().padStart(2, "0");
      const formattedDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

      const payload = {
        order_id: order.orderId,
        order_date: formattedDate,
        pickup_location: order.pickupLocation || "Home",
        billing_customer_name: order.customer.firstName || "Customer",
        billing_last_name: order.customer.lastName || "",
        billing_address: order.delivery.address,
        billing_city: order.delivery.city,
        billing_pincode: order.delivery.pinCode,
        billing_state: order.delivery.state,
        billing_country: order.delivery.country || "India",
        billing_email: order.customer.email || "orders@lightinmotion.in",
        billing_phone: order.customer.phone || "8351042099",
        shipping_is_billing: true,
        order_items: (order.items && order.items.length > 0 ? order.items : [
          {
            title: "LightinMotion Hardware",
            productId: "lim",
            quantity: 1,
            price: order.total || 1,
          }
        ]).map((it, idx) => ({
          name: it.title || "LightinMotion Hardware",
          sku: `${it.productId || "lim"}-${idx + 1}`,
          units: it.quantity || 1,
          selling_price: it.price || 1,
          discount: 0,
          tax: 0,
        })),
        payment_method: order.paymentMethod === "cod" ? "COD" : "Prepaid",
        sub_total: order.subtotal || order.total,
        length: 25,
        breadth: 15,
        height: 5,
        weight: 0.5,
      };

      const response = await fetch("https://apiv2.shiprocket.in/v1/external/orders/create/adhoc", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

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
}

export const shiprocket = new ShiprocketClient();
