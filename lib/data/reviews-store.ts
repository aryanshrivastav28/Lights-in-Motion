import { ReviewItem } from "./product-catalog";

export interface StoredProductReviews {
  productId: string;
  reviews: ReviewItem[];
}

// In-memory persistent reviews cache
const globalReviews: Record<string, ReviewItem[]> = {};

export function getProductReviews(productId: string): ReviewItem[] {
  return globalReviews[productId] || [];
}

export function addProductReview(productId: string, review: ReviewItem): ReviewItem[] {
  if (!globalReviews[productId]) {
    globalReviews[productId] = [];
  }
  // Add newest review to the front
  globalReviews[productId] = [review, ...globalReviews[productId]];
  return globalReviews[productId];
}

export function voteReviewHelpful(productId: string, reviewId: string): ReviewItem | null {
  const list = globalReviews[productId];
  if (!list) return null;
  const target = list.find((r) => r.id === reviewId);
  if (target) {
    target.helpfulCount += 1;
    return target;
  }
  return null;
}

export function syncAllReviews(allReviews: Record<string, ReviewItem[]>): void {
  Object.assign(globalReviews, allReviews);
}

export function getAllReviewsMap(): Record<string, ReviewItem[]> {
  return globalReviews;
}
