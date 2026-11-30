import { NextRequest, NextResponse } from "next/server";
import {
  getProductReviews,
  addProductReview,
  voteReviewHelpful,
  syncAllReviews,
  getAllReviewsMap,
} from "@/lib/data/reviews-store";
import { ReviewItem } from "@/lib/data/product-catalog";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (productId) {
      const reviews = getProductReviews(productId);
      return NextResponse.json({ success: true, reviews });
    }

    const all = getAllReviewsMap();
    return NextResponse.json({ success: true, reviewsMap: all });
  } catch (error) {
    console.error("Error fetching reviews:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch reviews" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { productId, action, reviewId, review } = body;

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "Missing productId" },
        { status: 400 }
      );
    }

    // Action: Helpful vote
    if (action === "helpful" && reviewId) {
      const updated = voteReviewHelpful(productId, reviewId);
      return NextResponse.json({ success: true, review: updated });
    }

    // Action: Add new review
    if (!review || !review.author || !review.comment) {
      return NextResponse.json(
        { success: false, error: "Review must include author and comments" },
        { status: 400 }
      );
    }

    const newReview: ReviewItem = {
      id: review.id || `rev-${Date.now()}`,
      author: review.author.trim(),
      rating: Number(review.rating) || 5,
      date: review.date || new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      title: (review.title || "").trim(),
      comment: review.comment.trim(),
      verified: true,
      helpfulCount: 0,
      media: Array.isArray(review.media) ? review.media : [],
    };

    const updatedReviews = addProductReview(productId, newReview);

    return NextResponse.json({
      success: true,
      review: newReview,
      reviews: updatedReviews,
    });
  } catch (error) {
    console.error("Error creating review:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit review" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    if (body.allReviews && typeof body.allReviews === "object") {
      syncAllReviews(body.allReviews);
      return NextResponse.json({ success: true });
    }
    return NextResponse.json(
      { success: false, error: "Invalid reviews payload" },
      { status: 400 }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to sync reviews" },
      { status: 500 }
    );
  }
}
