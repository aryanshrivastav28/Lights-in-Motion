import { ReviewItem } from "./product-catalog";
import { getCloudValue, setCloudValue } from "./cloud-store";

const REVIEWS_KV_KEY = "lim_reviews_v1";

let globalReviews: Record<string, ReviewItem[]> = {};

export async function getAllReviewsMapAsync(): Promise<Record<string, ReviewItem[]>> {
  const remote = await getCloudValue<Record<string, ReviewItem[]>>(REVIEWS_KV_KEY, globalReviews);
  if (remote && typeof remote === "object") {
    globalReviews = remote;
  }
  return globalReviews;
}

export async function getProductReviewsAsync(productId: string): Promise<ReviewItem[]> {
  const map = await getAllReviewsMapAsync();
  return map[productId] || [];
}

export async function addProductReviewAsync(productId: string, review: ReviewItem): Promise<ReviewItem[]> {
  await getAllReviewsMapAsync();
  if (!globalReviews[productId]) {
    globalReviews[productId] = [];
  }
  globalReviews[productId] = [review, ...globalReviews[productId]];
  await setCloudValue(REVIEWS_KV_KEY, globalReviews);
  return globalReviews[productId];
}

export async function voteReviewHelpfulAsync(productId: string, reviewId: string): Promise<ReviewItem | null> {
  await getAllReviewsMapAsync();
  const list = globalReviews[productId];
  if (!list) return null;
  const target = list.find((r) => r.id === reviewId);
  if (target) {
    target.helpfulCount += 1;
    await setCloudValue(REVIEWS_KV_KEY, globalReviews);
    return target;
  }
  return null;
}

export async function syncAllReviewsAsync(allReviews: Record<string, ReviewItem[]>): Promise<void> {
  await getAllReviewsMapAsync();
  Object.assign(globalReviews, allReviews);
  await setCloudValue(REVIEWS_KV_KEY, globalReviews);
}
