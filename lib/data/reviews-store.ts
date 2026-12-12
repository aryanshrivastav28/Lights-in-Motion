import { ReviewItem } from "./product-catalog";
import { getCloudValue, setCloudValue } from "./cloud-store";
import { SEED_REVIEWS_BY_PRODUCT, type ExtendedReviewItem } from "./reviews-seed";
import { resolveCanonicalId } from "./custom-catalog-store";
import { sortReviewsNewestFirst } from "@/lib/utils/review-sort";

export { SEED_REVIEWS_BY_PRODUCT, type ExtendedReviewItem };

const REVIEWS_KV_KEY = "lim_reviews_v1";
const REVIEWS_DELETED_KV_KEY = "lim_reviews_deleted_v1";

async function getDeletedReviewIdsAsync(): Promise<string[]> {
  const deleted = await getCloudValue<string[]>(REVIEWS_DELETED_KV_KEY, []);
  return Array.isArray(deleted) ? deleted : [];
}

async function setDeletedReviewIdsAsync(ids: string[]): Promise<void> {
  await setCloudValue(REVIEWS_DELETED_KV_KEY, Array.from(new Set(ids)));
}

function mergeSeedWithRemote(
  remote: Record<string, ExtendedReviewItem[]>,
  deletedIds: string[]
): Record<string, ExtendedReviewItem[]> {
  const deletedSet = new Set(deletedIds);
  const remoteIds = new Set<string>();

  for (const list of Object.values(remote || {})) {
    for (const r of list || []) {
      if (r?.id) remoteIds.add(r.id);
    }
  }

  const merged: Record<string, ExtendedReviewItem[]> = {};
  const allKeys = new Set([
    ...Object.keys(SEED_REVIEWS_BY_PRODUCT),
    ...Object.keys(remote || {}),
  ]);

  for (const key of allKeys) {
    const canonKey = key === "store" ? "store" : resolveCanonicalId(key);
    const byId = new Map<string, ExtendedReviewItem>();
    for (const existing of merged[canonKey] || []) {
      byId.set(existing.id, existing);
    }
    for (const r of remote?.[key] || []) {
      if (!r?.id || deletedSet.has(r.id)) continue;
      byId.set(r.id, { ...r, productId: r.productId ? resolveCanonicalId(r.productId) : canonKey });
    }
    for (const seed of SEED_REVIEWS_BY_PRODUCT[key] || []) {
      // Only include seed if not overridden anywhere in remote (even if moved to another product) and not deleted
      if (!remoteIds.has(seed.id) && !deletedSet.has(seed.id) && !byId.has(seed.id)) {
        byId.set(seed.id, seed);
      }
    }
    merged[canonKey] = sortReviewsNewestFirst(Array.from(byId.values()));
  }
  return merged;
}

export async function getAllReviewsMapAsync(): Promise<Record<string, ExtendedReviewItem[]>> {
  const [remote, deletedIds] = await Promise.all([
    getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {}),
    getDeletedReviewIdsAsync(),
  ]);
  return mergeSeedWithRemote(remote && typeof remote === "object" ? remote : {}, deletedIds);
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
  return sortReviewsNewestFirst(combined);
}

export async function getProductReviewsAsync(productId: string): Promise<ExtendedReviewItem[]> {
  if (productId === "all") {
    return getAllCombinedReviewsAsync();
  }
  const canonId = productId === "store" ? "store" : resolveCanonicalId(productId);
  const map = await getAllReviewsMapAsync();
  const specific = map[canonId] || [];
  const storeReviews = canonId === "store" ? [] : map["store"] || [];
  return sortReviewsNewestFirst([...specific, ...storeReviews]);
}

export async function addProductReviewAsync(
  productId: string,
  review: ExtendedReviewItem
): Promise<ExtendedReviewItem[]> {
  const canonId = productId === "store" ? "store" : resolveCanonicalId(productId);
  const [remote, deletedIds] = await Promise.all([
    getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {}),
    getDeletedReviewIdsAsync(),
  ]);
  const next = { ...(remote && typeof remote === "object" ? remote : {}) };
  const entry: ExtendedReviewItem = {
    ...review,
    productId: canonId,
    createdAt: review.createdAt || new Date().toISOString(),
  };
  next[canonId] = sortReviewsNewestFirst([
    entry,
    ...(next[canonId] || []).filter((r) => r.id !== entry.id),
  ]);

  await setCloudValue(REVIEWS_KV_KEY, next);
  if (deletedIds.includes(entry.id)) {
    await setDeletedReviewIdsAsync(deletedIds.filter((id) => id !== entry.id));
  }
  return getProductReviewsAsync(canonId);
}

export async function updateProductReviewAsync(params: {
  reviewId: string;
  currentProductId?: string;
  targetProductId?: string;
  updates: Partial<ExtendedReviewItem>;
}): Promise<{ review: ExtendedReviewItem; allReviews: ExtendedReviewItem[] } | null> {
  const { reviewId, currentProductId, targetProductId, updates } = params;
  const [remoteRaw, deletedIds] = await Promise.all([
    getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {}),
    getDeletedReviewIdsAsync(),
  ]);
  const remote = remoteRaw && typeof remoteRaw === "object" ? { ...remoteRaw } : {};
  const merged = mergeSeedWithRemote(remote, deletedIds);

  let found: ExtendedReviewItem | undefined;
  let foundKey = currentProductId || "";

  if (foundKey && merged[foundKey]) {
    found = merged[foundKey].find((r) => r.id === reviewId);
  }
  if (!found) {
    for (const [k, list] of Object.entries(merged)) {
      const candidate = list.find((r) => r.id === reviewId);
      if (candidate) {
        found = candidate;
        foundKey = k;
        break;
      }
    }
  }

  if (!found) return null;

  const destKey = (targetProductId || found.productId || foundKey || "store").trim();
  const updatedItem: ExtendedReviewItem = {
    ...found,
    ...updates,
    id: reviewId,
    productId: destKey,
  };

  let replacedInPlace = false;
  for (const key of Object.keys(remote)) {
    const list = remote[key] || [];
    if (key === destKey && list.some((r) => r.id === reviewId)) {
      remote[key] = list.map((r) => (r.id === reviewId ? updatedItem : r));
      replacedInPlace = true;
    } else {
      const filtered = list.filter((r) => r.id !== reviewId);
      if (filtered.length !== list.length) {
        remote[key] = filtered;
      }
    }
  }

  if (!replacedInPlace) {
    remote[destKey] = [updatedItem, ...(remote[destKey] || [])];
  }

  await setCloudValue(REVIEWS_KV_KEY, remote);
  if (deletedIds.includes(reviewId)) {
    await setDeletedReviewIdsAsync(deletedIds.filter((id) => id !== reviewId));
  }

  return {
    review: updatedItem,
    allReviews: await getAllCombinedReviewsAsync(),
  };
}

export async function deleteProductReviewAsync(
  reviewId: string
): Promise<{ deleted: boolean; allReviews: ExtendedReviewItem[] }> {
  const [remoteRaw, deletedIds] = await Promise.all([
    getCloudValue<Record<string, ExtendedReviewItem[]>>(REVIEWS_KV_KEY, {}),
    getDeletedReviewIdsAsync(),
  ]);
  const remote = remoteRaw && typeof remoteRaw === "object" ? { ...remoteRaw } : {};
  let changed = false;

  for (const key of Object.keys(remote)) {
    const list = remote[key] || [];
    const filtered = list.filter((r) => r.id !== reviewId);
    if (filtered.length !== list.length) {
      remote[key] = filtered;
      changed = true;
    }
  }

  if (changed) {
    await setCloudValue(REVIEWS_KV_KEY, remote);
  }
  await setDeletedReviewIdsAsync([...deletedIds, reviewId]);

  return {
    deleted: true,
    allReviews: await getAllCombinedReviewsAsync(),
  };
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
