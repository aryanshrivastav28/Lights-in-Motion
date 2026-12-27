import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { isAdminRequest, requireAdmin } from "@/lib/security/admin-auth";
import { getSessionUserFromRequest } from "@/lib/data/customers-store";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getOrdersAsync } from "@/lib/data/orders-store";
import {
  getProductReviewsAsync,
  addProductReviewAsync,
  updateProductReviewAsync,
  deleteProductReviewAsync,
  voteReviewHelpfulAsync,
  syncAllReviewsAsync,
  getAllReviewsMapAsync,
  getAllCombinedReviewsAsync,
  type ExtendedReviewItem,
} from "@/lib/data/reviews-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function revalidateReviewPaths(productIds: (string | undefined)[]) {
  revalidatePath("/");
  revalidatePath("/store");
  for (const pid of productIds) {
    if (pid && pid !== "store" && pid !== "all") {
      revalidatePath(`/products/${pid}`);
      revalidatePath(`/product/${pid}`);
    }
  }
}

export async function GET(request: NextRequest) {
  try {
    const admin = isAdminRequest(request);
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    const sanitizeList = (list: ExtendedReviewItem[]) =>
      admin ? list : list.map(({ customerEmail: _omit, ...rest }) => rest);

    if (productId) {
      const limited = enforceRateLimit(request, {
        keyPrefix: "reviews_get_product",
        max: 60,
        windowMs: 60 * 1000,
      });
      if (limited) return limited;
      const reviews = await getProductReviewsAsync(productId);
      return NextResponse.json({ success: true, reviews: sanitizeList(reviews) });
    }

    // Require Admin login to read the full multi-product /api/reviews index directly
    const denied = requireAdmin(request);
    if (denied) return denied;

    const [reviewsMap, allReviews] = await Promise.all([
      getAllReviewsMapAsync(),
      getAllCombinedReviewsAsync(),
    ]);
    return NextResponse.json({
      success: true,
      reviewsMap,
      allReviews,
    });
  } catch (error) {
    console.error("Error fetching reviews:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch reviews" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const limited = enforceRateLimit(request, {
    keyPrefix: "reviews_post",
    max: 12,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;
  try {
    const admin = isAdminRequest(request);
    const customerUser = admin ? null : getSessionUserFromRequest(request);
    const body = await request.json();
    const { productId, action, reviewId, review } = body;

    if (!productId) {
      return NextResponse.json({ success: false, error: "Missing productId" }, { status: 400 });
    }

    if (action === "helpful" && reviewId) {
      const updated = await voteReviewHelpfulAsync(productId, reviewId);
      return NextResponse.json({ success: true, review: updated });
    }

    // Creating a review requires either signed-in Customer (verified buyer) or Admin login
    if (!admin && !customerUser) {
      return NextResponse.json(
        { success: false, error: "Please sign in with your account to submit a review." },
        { status: 401 }
      );
    }

    if (!review || !review.author || !review.comment) {
      return NextResponse.json(
        { success: false, error: "Review must include author and comments" },
        { status: 400 }
      );
    }

    if (!admin && customerUser) {
      const orders = await getOrdersAsync();
      const verifiedEmail = customerUser.email.trim().toLowerCase();
      const hasOrdered = orders.some(
        (o) =>
          !o.cancelled &&
          (o.customer?.email || "").trim().toLowerCase() === verifiedEmail
      );
      if (!hasOrdered) {
        return NextResponse.json(
          {
            success: false,
            error: "Only customers who have placed an order can submit a product review. Please sign in with the email used on your order.",
          },
          { status: 403 }
        );
      }

      const existingReviews = await getProductReviewsAsync(productId);
      const alreadyReviewed = existingReviews.some(
        (r) =>
          r.customerEmail &&
          r.customerEmail.trim().toLowerCase() === verifiedEmail
      );
      if (alreadyReviewed) {
        return NextResponse.json(
          {
            success: false,
            error: "You have already submitted a review for this product.",
          },
          { status: 409 }
        );
      }
    }

    const formattedDate =
      review.date && String(review.date).trim()
        ? String(review.date).trim()
        : new Date().toLocaleDateString("en-US", {
            month: "long",
            day: "numeric",
            year: "numeric",
          });

    const location = review.location ? String(review.location).trim() : "";
    const dateWithLocation =
      location && !formattedDate.includes(location)
        ? `${formattedDate} • ${location}`
        : formattedDate;

    const createdAt =
      review.createdAt && !Number.isNaN(Date.parse(String(review.createdAt)))
        ? new Date(String(review.createdAt)).toISOString()
        : new Date().toISOString();

    const submittedEmail =
      !admin && customerUser
        ? customerUser.email.trim()
        : review.email
          ? String(review.email).trim()
          : review.customerEmail
            ? String(review.customerEmail).trim()
            : undefined;

    const isVerifiedBuyer =
      admin
        ? typeof review.verified === "boolean"
          ? review.verified
          : true
        : true;

    const newReview: ExtendedReviewItem = {
      id: admin && review.id ? review.id : `rev-${Date.now()}`,
      productId,
      productName: review.productName ? String(review.productName).trim() : undefined,
      location: location || undefined,
      author: String(review.author).trim().slice(0, 80),
      rating: Math.min(5, Math.max(1, Number(review.rating) || 5)),
      date: dateWithLocation,
      createdAt,
      customerEmail: submittedEmail,
      source:
        admin && (review.source === "admin" || review.source === "seed" || review.source === "customer")
          ? review.source
          : "customer",
      title: (review.title || "").trim().slice(0, 120),
      comment: String(review.comment).trim().slice(0, 2500),
      verified: isVerifiedBuyer,
      helpfulCount: admin ? Number(review.helpfulCount) || 0 : 0,
      media: Array.isArray(review.media) ? review.media : [],
    };

    const updatedReviews = await addProductReviewAsync(productId, newReview);
    const allReviews = await getAllCombinedReviewsAsync();
    revalidateReviewPaths([productId]);

    const sanitizeList = (list: ExtendedReviewItem[]) =>
      admin ? list : list.map(({ customerEmail: _omit, ...rest }) => rest);
    const { customerEmail: _omitEmail, ...safeNewReview } = newReview;

    return NextResponse.json({
      success: true,
      review: admin ? newReview : safeNewReview,
      reviews: sanitizeList(updatedReviews),
      allReviews: sanitizeList(allReviews),
    });
  } catch (error) {
    console.error("Error creating review:", error);
    return NextResponse.json(
      { success: false, error: "Failed to submit review" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { reviewId, currentProductId, targetProductId, updates } = body;

    if (!reviewId || !updates || typeof updates !== "object") {
      return NextResponse.json(
        { success: false, error: "Missing reviewId or updates" },
        { status: 400 }
      );
    }

    const sanitizedUpdates: Partial<ExtendedReviewItem> = {};
    if (typeof updates.author === "string") sanitizedUpdates.author = updates.author.trim();
    if (typeof updates.title === "string") sanitizedUpdates.title = updates.title.trim();
    if (typeof updates.comment === "string") sanitizedUpdates.comment = updates.comment.trim();
    if (typeof updates.date === "string") sanitizedUpdates.date = updates.date.trim();
    if (typeof updates.location === "string") sanitizedUpdates.location = updates.location.trim();
    if (typeof updates.productName === "string")
      sanitizedUpdates.productName = updates.productName.trim();
    if (updates.rating !== undefined) {
      sanitizedUpdates.rating = Math.min(5, Math.max(1, Number(updates.rating) || 5));
    }
    if (typeof updates.verified === "boolean") sanitizedUpdates.verified = updates.verified;
    if (Array.isArray(updates.media)) sanitizedUpdates.media = updates.media;

    const result = await updateProductReviewAsync({
      reviewId: String(reviewId),
      currentProductId: currentProductId ? String(currentProductId) : undefined,
      targetProductId: targetProductId ? String(targetProductId) : undefined,
      updates: sanitizedUpdates,
    });

    if (!result) {
      return NextResponse.json({ success: false, error: "Review not found" }, { status: 404 });
    }

    revalidateReviewPaths([currentProductId, targetProductId, result.review.productId]);

    return NextResponse.json({
      success: true,
      review: result.review,
      allReviews: result.allReviews,
    });
  } catch (error) {
    console.error("Error updating review:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update review" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    let reviewId = searchParams.get("reviewId");
    let productId = searchParams.get("productId") || undefined;

    if (!reviewId) {
      const body = await request.json().catch(() => ({}));
      reviewId = body?.reviewId;
      productId = body?.productId || productId;
    }

    if (!reviewId) {
      return NextResponse.json({ success: false, error: "Missing reviewId" }, { status: 400 });
    }

    const result = await deleteProductReviewAsync(String(reviewId));
    revalidateReviewPaths([productId]);

    return NextResponse.json({
      success: true,
      deleted: result.deleted,
      allReviews: result.allReviews,
    });
  } catch (error) {
    console.error("Error deleting review:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete review" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    if (body.allReviews && typeof body.allReviews === "object") {
      await syncAllReviewsAsync(body.allReviews);
      revalidateReviewPaths(Object.keys(body.allReviews));
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ success: false, error: "Invalid reviews payload" }, { status: 400 });
  } catch {
    return NextResponse.json({ success: false, error: "Failed to sync reviews" }, { status: 500 });
  }
}
