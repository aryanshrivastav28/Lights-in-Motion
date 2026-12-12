import type { ReviewItem } from "@/lib/data/product-catalog";

export interface SortableReview extends ReviewItem {
  createdAt?: string;
}

/**
 * Extracts a reliable numeric timestamp (ms) so reviews always sort strictly latest-first
 * across Homepage, Store, Product pages, and Admin ReviewsManager.
 */
export function getReviewTimestamp(review: SortableReview): number {
  if (review.createdAt) {
    const parsedIso = Date.parse(review.createdAt);
    if (Number.isFinite(parsedIso)) return parsedIso;
  }

  // Extract epoch ms from customer/admin IDs like "rev-1796822594395"
  const idMatch = String(review.id || "").match(/^rev-(\d{12,15})(?:-|$)/);
  if (idMatch?.[1]) {
    const idTs = Number(idMatch[1]);
    if (Number.isFinite(idTs) && idTs > 0) return idTs;
  }

  // Fall back to human date string (stripping " • City, State, Country")
  if (review.date) {
    const cleanDate = String(review.date).split("•")[0].trim();
    const parsedDate = Date.parse(cleanDate);
    if (Number.isFinite(parsedDate)) return parsedDate;
  }

  return 0;
}

export function sortReviewsNewestFirst<T extends SortableReview>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const diff = getReviewTimestamp(b) - getReviewTimestamp(a);
    if (diff !== 0) return diff;
    return String(b.id || "").localeCompare(String(a.id || ""));
  });
}
