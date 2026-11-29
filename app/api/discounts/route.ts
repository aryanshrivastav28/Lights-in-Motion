import { NextRequest, NextResponse } from "next/server";
import {
  getDiscounts,
  addDiscount,
  deleteDiscount,
  validateCoupon,
  syncDiscounts,
} from "@/lib/data/discounts-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code");
    const amount = searchParams.get("amount");

    // If query parameters are provided, validate coupon for checkout
    if (code) {
      const cartTotal = amount ? parseFloat(amount) : 0;
      const result = validateCoupon(code, cartTotal);
      return NextResponse.json(result);
    }

    // Otherwise return list of all discounts for admin
    const discounts = getDiscounts();
    return NextResponse.json({
      success: true,
      discounts,
    });
  } catch (error) {
    console.error("Failed to fetch discounts:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, type, value, description, minSubtotal } = body;

    if (!code || !code.trim()) {
      return NextResponse.json({ success: false, error: "Discount code is required." }, { status: 400 });
    }

    const numValue = parseFloat(value);
    if (isNaN(numValue) || numValue <= 0) {
      return NextResponse.json({ success: false, error: "Please enter a valid discount value greater than 0." }, { status: 400 });
    }

    if (type === "percentage" && numValue > 100) {
      return NextResponse.json({ success: false, error: "Percentage discount cannot exceed 100%." }, { status: 400 });
    }

    const newCoupon = addDiscount({
      code: code.trim(),
      type: type === "fixed" ? "fixed" : "percentage",
      value: numValue,
      description: description || undefined,
      minSubtotal: minSubtotal ? parseFloat(minSubtotal) : 0,
    });

    return NextResponse.json({
      success: true,
      discount: newCoupon,
      message: `Discount code "${newCoupon.code}" created successfully!`,
    });
  } catch (error) {
    console.error("Failed to create discount:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const code = searchParams.get("code");

    const target = id || code;
    if (!target) {
      return NextResponse.json({ success: false, error: "Discount ID or Code required." }, { status: 400 });
    }

    const deleted = deleteDiscount(target);
    return NextResponse.json({
      success: deleted,
      message: deleted ? "Discount code deleted." : "Discount code not found.",
    });
  } catch (error) {
    console.error("Failed to delete discount:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (Array.isArray(body.discounts)) {
      const synced = syncDiscounts(body.discounts);
      return NextResponse.json({ success: true, count: synced.length, discounts: synced });
    }
    return NextResponse.json({ success: false, error: "Invalid discounts array" }, { status: 400 });
  } catch (error) {
    console.error("Failed to sync discounts:", error);
    return NextResponse.json({ success: false, error: "Internal server error" }, { status: 500 });
  }
}
