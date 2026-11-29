export interface DiscountCoupon {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number; // e.g. 10 for 10%, or 200 for ₹200
  description: string;
  minSubtotal?: number;
  usedCount: number;
  createdAt: string;
  isActive: boolean;
}

// In-memory persistent discounts store initialized with standard default codes
let discountsStore: DiscountCoupon[] = [
  {
    id: "disc-1",
    code: "LIGHT10",
    type: "percentage",
    value: 10,
    description: "10% off entire order",
    minSubtotal: 0,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  },
  {
    id: "disc-2",
    code: "DIWALI10",
    type: "percentage",
    value: 10,
    description: "10% festive ambient sync discount",
    minSubtotal: 0,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  },
  {
    id: "disc-3",
    code: "WELCOME10",
    type: "percentage",
    value: 10,
    description: "10% off for first-time buyers",
    minSubtotal: 0,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  },
];

export function getDiscounts(): DiscountCoupon[] {
  return discountsStore;
}

export function syncDiscounts(incomingDiscounts: DiscountCoupon[]): DiscountCoupon[] {
  const existingCodes = new Set(discountsStore.map((d) => d.code.toUpperCase()));
  const toAdd = incomingDiscounts.filter((d) => !existingCodes.has(d.code.toUpperCase()));
  if (toAdd.length > 0) {
    discountsStore = [...toAdd, ...discountsStore];
  }
  return discountsStore;
}

export function addDiscount(input: {
  code: string;
  type: "percentage" | "fixed";
  value: number;
  description?: string;
  minSubtotal?: number;
}): DiscountCoupon {
  const normalizedCode = input.code.trim().toUpperCase();
  
  // Check if exists
  const existingIndex = discountsStore.findIndex((d) => d.code === normalizedCode);
  if (existingIndex !== -1) {
    discountsStore[existingIndex] = {
      ...discountsStore[existingIndex],
      type: input.type,
      value: input.value,
      description: input.description || `${input.type === "percentage" ? `${input.value}%` : `₹${input.value}`} off`,
      minSubtotal: input.minSubtotal || 0,
      isActive: true,
    };
    return discountsStore[existingIndex];
  }

  const newDiscount: DiscountCoupon = {
    id: `disc-${Date.now()}`,
    code: normalizedCode,
    type: input.type,
    value: input.value,
    description: input.description || `${input.type === "percentage" ? `${input.value}%` : `₹${input.value}`} off`,
    minSubtotal: input.minSubtotal || 0,
    usedCount: 0,
    createdAt: new Date().toISOString(),
    isActive: true,
  };

  discountsStore = [newDiscount, ...discountsStore];
  return newDiscount;
}

export function deleteDiscount(idOrCode: string): boolean {
  const initialLength = discountsStore.length;
  discountsStore = discountsStore.filter(
    (d) => d.id !== idOrCode && d.code.toUpperCase() !== idOrCode.toUpperCase()
  );
  return discountsStore.length < initialLength;
}

export function incrementDiscountUsage(code: string): void {
  const normalized = code.trim().toUpperCase();
  const index = discountsStore.findIndex((d) => d.code === normalized);
  if (index !== -1) {
    discountsStore[index].usedCount += 1;
  }
}

export function validateCoupon(code: string, cartTotal: number): {
  valid: boolean;
  discountAmount: number;
  message: string;
  coupon?: DiscountCoupon;
} {
  const normalized = code.trim().toUpperCase();
  const coupon = discountsStore.find((d) => d.code === normalized && d.isActive);

  if (!coupon) {
    return {
      valid: false,
      discountAmount: 0,
      message: "Invalid discount code.",
    };
  }

  if (coupon.minSubtotal && cartTotal < coupon.minSubtotal) {
    return {
      valid: false,
      discountAmount: 0,
      message: `Minimum order of ₹${coupon.minSubtotal.toLocaleString("en-IN")} required for "${coupon.code}".`,
    };
  }

  let discountAmount = 0;
  if (coupon.type === "percentage") {
    discountAmount = Math.round(cartTotal * (coupon.value / 100));
  } else {
    discountAmount = Math.min(cartTotal, coupon.value);
  }

  return {
    valid: true,
    discountAmount,
    message: `Coupon "${coupon.code}" applied: ${coupon.type === "percentage" ? `${coupon.value}% OFF` : `₹${coupon.value} OFF`} (-₹${discountAmount.toLocaleString("en-IN")})`,
    coupon,
  };
}
