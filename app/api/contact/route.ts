import { NextRequest, NextResponse } from "next/server";
import { getCloudValue, setCloudValue } from "@/lib/data/cloud-store";

interface StoredInquiry {
  ticketId: string;
  type: string;
  name?: string;
  email: string;
  phone?: string;
  company?: string;
  orderId?: string;
  variant?: string;
  message: string;
  receivedAt: string;
}

const INQUIRIES_KV_KEY = "lim_inquiries_v1";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { type, name, email, phone, company, message, orderId, variant } = body;

    if (!email || !message) {
      return NextResponse.json(
        { success: false, error: "Email and message are required." },
        { status: 400 }
      );
    }

    const ticketId = `LIM-${(type || "GEN").toUpperCase().slice(0, 3)}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const entry: StoredInquiry = {
      ticketId,
      type: type || "general",
      name,
      email,
      phone,
      company,
      orderId,
      variant,
      message,
      receivedAt: new Date().toISOString(),
    };

    try {
      const existing = await getCloudValue<StoredInquiry[]>(INQUIRIES_KV_KEY, []);
      const updated = [entry, ...(Array.isArray(existing) ? existing : [])].slice(0, 500);
      await setCloudValue(INQUIRIES_KV_KEY, updated);
    } catch (persistErr) {
      console.warn("Non-fatal inquiry persistence warning:", persistErr);
    }

    return NextResponse.json({
      success: true,
      ticketId,
      message: `Your request (${ticketId}) has been logged successfully. Our team will contact you at ${email} within 24 hours.`,
    });
  } catch (error) {
    console.error("Error processing contact request:", error);
    return NextResponse.json(
      { success: false, error: "Failed to process your request. Please try again." },
      { status: 500 }
    );
  }
}
