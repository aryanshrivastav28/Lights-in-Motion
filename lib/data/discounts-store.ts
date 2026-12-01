import { getCloudValue, setCloudValue } from "./cloud-store";

export interface DiscountCoupon {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number;
  description: string;
  minSubtotal?: number;
  usedCount: number;
  createdAt: string;
  isActive: boolean;
}

const DISCOUNTS_KV_KEY = "lim_discounts_v1";

const DEFAULT_DISCOUNTS: DiscountCoupon[] = [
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

let discountsStore: DiscountCoupon[] = [...DEFAULT_DISCOUNTS];

export async function getDiscountsAsync(): Promise<DiscountCoupon[]> {
  const remote = await getCloudValue<DiscountCoupon[]>(DISCOUNTS_KV_KEY, discountsStore);
  if (Array.isArray(remote) && remote.length > 0) {
    discountsStore = remote;
  }
  return discountsStore;
}

export async function syncDiscountsAsync(incomingDiscounts: DiscountCoupon[]): Promise<DiscountCoupon[]> {
  await getDiscountsAsync();
  const existingCodes = new Set(discountsStore.map((d) => d.code.toUpperCase()));
  const toAdd = incomingDiscounts.filter((d) => !existingCodes.has(d.code.toUpperCase()));
  if (toAdd.length > 0) {
    discountsStore = [...toAdd, ...discountsStore];
    await setCloudValue(DISCOUNTS_KV_KEY, discountsStore);
  }
  return discountsStore;
}

export async function addDiscountAsync(input: {
  code: string;
  type: "percentage" | "fixed";
  value: number;
  description?: string;
  minSubtotal?: number;
}): Promise<DiscountCoupon> {
  await getDiscountsAsync();
  const normalizedCode = input.code.trim().toUpperCase();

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
    await setCloudValue(DISCOUNTS_KV_KEY, discountsStore);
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
  await setCloudValue(DISCOUNTS_KV_KEY, discountsStore);
  return newDiscount;
}

export async function deleteDiscountAsync(idOrCode: string): Promise<boolean> {
  await getDiscountsAsync();
  const initialLength = discountsStore.length;
  discountsStore = discountsStore.filter(
    (d) => d.id !== idOrCode && d.code.toUpperCase() !== idOrCode.toUpperCase()
  );
  if (discountsStore.length < initialLength) {
    await setCloudValue(DISCOUNTS_KV_KEY, discountsStore);
    return true;
  }
  return false;
}

export async function incrementDiscountUsageAsync(code: string): Promise<void> {
  await getDiscountsAsync();
  const normalized = code.trim().toUpperCase();
  const index = discountsStore.findIndex((d) => d.code === normalized);
  if (index !== -1) {
    discountsStore[index].usedCount += 1;
    await setCloudValue(DISCOUNTS_KV_KEY, discountsStore);
  }
}

export async function validateCouponAsync(code: string, cartTotal: number): Promise<{
  valid: boolean;
  discountAmount: number;
  message: string;
  coupon?: DiscountCoupon;
}> {
  await getDiscountsAsync();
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
