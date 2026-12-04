import { ReviewItem } from "./product-catalog";
import { getCloudValue, setCloudValue } from "./cloud-store";
import { SEED_REVIEWS_BY_PRODUCT, type ExtendedReviewItem } from "./reviews-seed";

export { SEED_REVIEWS_BY_PRODUCT, type ExtendedReviewItem };

const REVIEWS_KV_KEY = "lim_reviews_v1";

function mergeSeedWithRemote(
  remote: Record<string, ExtendedReviewItem[]>
): Record<string, ExtendedReviewItem[]> {
  const merged: Record<string, ExtendedReviewItem[]> = {};
  const allKeys = new Set([
    ...Object.keys(SEED_REVIEWS_BY_PRODUCT),
    ...Object.keys(remote || {}),
  ]);

  for (const key of allKeys) {
    const byId = new Map<string, ExtendedReviewItem>();
    for (const r of remote?.[key] || []) {
      byId.set(r.id, r);
    }
    for (const seed of SEED_REVIEWS_BY_PRODUCT[key] || []) {
      if (!byId.has(seed.id)) {
        byId.set(seed.id, seed);
      }
    }
    merged[key] = Array.from(byId.values());
  }
  return merged;
}

export async function getAllReviewsMapAsync(): Promise<Record<string, ExtendedReviewItem[]>> {
  const remote = await getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {});
  return mergeSeedWithRemote(remote && typeof remote === "object" ? remote : {});
}

export async function getAllCombinedReviewsAsync(): Promise<ExtendedReviewItem[]> {
  const map = await getAllReviewsMapAsync();
  const seen = new Set<string>();
  const combined: ExtendedReviewItem[] = [];
  for (const [pid, list] of Object.entries(map)) {
    for (const rev of list) {
      if (seen.has(rev.id)) continue;
      seen.add(rev.id);
      combined.push({ ...rev, productId: rev.productId || pid });
    }
  }
  return combined;
}

export async function getProductReviewsAsync(productId: string): Promise<ExtendedReviewItem[]> {
  if (productId === "all") {
    return getAllCombinedReviewsAsync();
  }
  const map = await getAllReviewsMapAsync();
  const specific = map[productId] || [];
  const storeReviews = productId === "store" ? [] : map["store"] || [];
  return [...specific, ...storeReviews];
}

export async function addProductReviewAsync(
  productId: string,
  review: ReviewItem
): Promise<ExtendedReviewItem[]> {
  const remote = await getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {});
  const next = { ...(remote && typeof remote === "object" ? remote : {}) };
  next[productId] = [{ ...review, productId }, ...(next[productId] || [])];
  await setCloudValue(REVIEWS_KV_KEY, next);
  return getProductReviewsAsync(productId);
}

export async function voteReviewHelpfulAsync(
  productId: string,
  reviewId: string
): Promise<ExtendedReviewItem | null> {
  const map = await getAllReviewsMapAsync();
  const list = map[productId];
  if (!list) return null;
  const target = list.find((r) => r.id === reviewId);
  if (!target) return null;

  const updatedTarget: ExtendedReviewItem = {
    ...target,
    helpfulCount: (target.helpfulCount || 0) + 1,
  };
  const remote = await getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {});
  const next = { ...(remote && typeof remote === "object" ? remote : {}) };
  const curList = next[productId] || [...list];
  const idx = curList.findIndex((r) => r.id === reviewId);
  if (idx >= 0) {
    curList[idx] = updatedTarget;
  } else {
    curList.push(updatedTarget);
  }
  next[productId] = curList;
  await setCloudValue(REVIEWS_KV_KEY, next);
  return updatedTarget;
}

export async function syncAllReviewsAsync(allReviews: Record<string, ReviewItem[]>): Promise<void> {
  const remote = await getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {});
  const next = { ...(remote && typeof remote === "object" ? remote : {}), ...allReviews };
  await setCloudValue(REVIEWS_KV_KEY, next);
}
