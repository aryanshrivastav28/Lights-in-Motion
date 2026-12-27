import {
  getAllMergedProducts,
  getMergedProduct,
} from "@/lib/data/custom-catalog-store";
import { validateCouponAsync } from "@/lib/data/discounts-store";

export interface IncomingCartLine {
  id?: string;
  productId?: string;
  slug?: string;
  variantId?: string;
  variantName?: string;
  quantity?: number;
}

export interface VerifiedCheckoutItem {
  id: string;
  productId: string;
  title: string;
  variantId: string;
  variantName: string;
  sku?: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  quantity: number;
}

export type CheckoutPricingResult =
  | {
      ok: true;
      items: VerifiedCheckoutItem[];
      subtotal: number;
      discount: number;
      discountCode?: string;
      shipping: number;
      total: number;
    }
  | {
      ok: false;
      error: string;
      status: number;
    };

export async function computeVerifiedCheckoutPricing(
  rawItems: unknown,
  rawDiscountCode?: unknown
): Promise<CheckoutPricingResult> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: "Cart cannot be empty.", status: 400 };
  }
  if (rawItems.length > 30) {
    return { ok: false, error: "Too many line items in cart.", status: 400 };
  }

  const allProducts = await getAllMergedProducts();
  const verifiedItems: VerifiedCheckoutItem[] = [];
  let subtotal = 0;

  for (const rawLine of rawItems) {
    const line = (rawLine || {}) as IncomingCartLine;
    const rawQty = Number(line.quantity);
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > 50) {
      return {
        ok: false,
        error: "Invalid item quantity.",
        status: 400,
      };
    }

    const lookupId = String(line.productId || line.slug || "").trim();
    if (!lookupId) {
      return { ok: false, error: "Missing product identifier.", status: 400 };
    }

    let product = await getMergedProduct(lookupId);
    if (!product) {
      product =
        allProducts.find(
          (p) =>
            p.id.toLowerCase() === lookupId.toLowerCase() ||
            p.slug.toLowerCase() === lookupId.toLowerCase()
        ) || null;
    }

    if (!product) {
      return {
        ok: false,
        error: `Unknown product "${lookupId}". Please refresh your cart.`,
        status: 400,
      };
    }

    const variants = Array.isArray(product.variants) ? product.variants : [];
    const reqVariantId = String(line.variantId || "").trim();
    const reqVariantName = String(line.variantName || "").trim();

    let matchedVariant =
      variants.find((v) => reqVariantId && v.id === reqVariantId) ||
      variants.find(
        (v) =>
          reqVariantName &&
          v.name.trim().toLowerCase() === reqVariantName.toLowerCase()
      );

    if (!matchedVariant && variants.length === 1) {
      matchedVariant = variants[0];
    }

    if (variants.length > 1 && !matchedVariant) {
      return {
        ok: false,
        error: `Invalid product variant for "${product.title}".`,
        status: 400,
      };
    }

    const unitPrice = matchedVariant
      ? Number(matchedVariant.priceInINR)
      : Number(product.basePriceInINR);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return {
        ok: false,
        error: `Invalid server pricing for "${product.title}".`,
        status: 400,
      };
    }

    const variantId = matchedVariant?.id || reqVariantId || "standard";
    const variantName = matchedVariant?.name || reqVariantName || "Standard";
    const compareAtPrice = matchedVariant?.compareAtPriceInINR ?? product.compareAtPriceInINR;

    subtotal += unitPrice * rawQty;
    verifiedItems.push({
      id: `${product.id}-${variantId}`,
      productId: product.id,
      title: product.title,
      variantId,
      variantName,
      sku: matchedVariant?.sku,
      price: unitPrice,
      compareAtPrice:
        typeof compareAtPrice === "number" && Number.isFinite(compareAtPrice)
          ? compareAtPrice
          : undefined,
      image: product.images?.[0] || "/logo.png",
      quantity: rawQty,
    });
  }

  let discount = 0;
  let appliedDiscountCode: string | undefined;

  const cleanCode =
    typeof rawDiscountCode === "string" ? rawDiscountCode.trim().toUpperCase() : "";
  if (cleanCode) {
    const couponCheck = await validateCouponAsync(cleanCode, subtotal);
    if (couponCheck.valid && couponCheck.discountAmount > 0) {
      discount = Math.min(subtotal, Math.max(0, Math.round(couponCheck.discountAmount)));
      appliedDiscountCode = couponCheck.coupon?.code || cleanCode;
    }
  }

  const shipping = 0;
  const total = Math.max(0, subtotal - discount + shipping);

  return {
    ok: true,
    items: verifiedItems,
    subtotal,
    discount,
    discountCode: appliedDiscountCode,
    shipping,
    total,
  };
}
