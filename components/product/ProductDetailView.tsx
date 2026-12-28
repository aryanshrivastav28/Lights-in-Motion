"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DetailedProduct,
  ProductVariant,
  ReviewItem,
  ReviewMedia,
  PRODUCT_CATALOG,
} from "@/lib/data/product-catalog";
import { useLocalization } from "@/context/LocalizationContext";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { ReelsShowcase } from "@/components/shared/ReelsShowcase";
import { cn } from "@/lib/utils/cn";
import {
  fetchSyncedCatalog,
  getBaseUniqueProducts,
  isImageFile,
  isVideoFile,
  resolveClientCanonicalId,
  subscribeCatalogUpdates,
  uploadProductMediaFile,
} from "@/lib/utils/catalog-sync";
import { sortReviewsNewestFirst } from "@/lib/utils/review-sort";
import { toFreeCdnAssetUrl, toLocalAssetFallback } from "@/lib/utils/free-cdn";

interface ProductDetailViewProps {
  product: DetailedProduct;
  initialReviews?: ReviewItem[];
  initialRelatedProducts?: DetailedProduct[];
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  product,
  initialReviews = [],
  initialRelatedProducts,
}) => {
  const router = useRouter();
  const { t, formatPrice } = useLocalization();
  const { addToCart, openCart, closeCart } = useCart();
  const { user, openAuthModal } = useAuth();

  // Active Variant & Price
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant>(
    product.variants[0] || {
      id: "default",
      name: "Standard",
      priceInINR: product.basePriceInINR,
    }
  );

  // Active dynamic product state (synced with admin uploads and /api/products)
  const [currentProduct, setCurrentProduct] = useState<DetailedProduct>(product);

  // Dynamic Related products state (synced across all surfaces)
  const [relatedProducts, setRelatedProducts] = useState<DetailedProduct[]>(() =>
    initialRelatedProducts && initialRelatedProducts.length > 0
      ? initialRelatedProducts
      : getBaseUniqueProducts()
          .filter((p) => p.id !== resolveClientCanonicalId(product.id))
          .slice(0, 4)
  );

  // Memoized deduplicated images for current product
  const uniqueImages = React.useMemo(() => {
    const raw = currentProduct.images || [];
    return raw.filter((img, idx, arr) => arr.indexOf(img) === idx);
  }, [currentProduct.images]);

  useEffect(() => {
    let mounted = true;
    const canonicalTargetId = resolveClientCanonicalId(product.id);

    const syncAll = async () => {
      const { products } = await fetchSyncedCatalog();
      if (!mounted) return;

      const matched = products.find(
        (p) =>
          resolveClientCanonicalId(p.id) === canonicalTargetId ||
          p.slug === product.slug
      );
      if (matched) {
        setCurrentProduct(matched);
      }

      setRelatedProducts(
        products
          .filter((p) => resolveClientCanonicalId(p.id) !== canonicalTargetId)
          .slice(0, 4)
      );
    };

    const timer =
      initialRelatedProducts && initialRelatedProducts.length > 0
        ? null
        : setTimeout(() => {
            syncAll();
          }, 800);
    const unsubscribe = subscribeCatalogUpdates(() => {
      syncAll();
    });

    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [product.id, product.slug]);

  // Keep selectedVariant synced with live variant pricing/details from admin
  useEffect(() => {
    const liveVariants = currentProduct.variants || [];
    if (liveVariants.length === 0) {
      setSelectedVariant({
        id: "default",
        name: "Standard",
        priceInINR: currentProduct.basePriceInINR,
        compareAtPriceInINR: currentProduct.compareAtPriceInINR,
      });
      return;
    }
    setSelectedVariant((prev) => {
      const match = liveVariants.find((v) => v.id === prev?.id) || liveVariants[0];
      return match;
    });
  }, [currentProduct.variants, currentProduct.basePriceInINR, currentProduct.compareAtPriceInINR]);

  // Quantity Stepper
  const [quantity, setQuantity] = useState<number>(1);

  // Active Media tab: "image" or "video"
  const [activeMedia, setActiveMedia] = useState<"image" | "video">(
    product.video ? "video" : "image"
  );

  // Keep activeMedia aligned with available media
  useEffect(() => {
    if (uniqueImages.length === 0 && currentProduct.video) {
      setActiveMedia("video");
    } else if (!currentProduct.video && uniqueImages.length > 0) {
      setActiveMedia("image");
    }
  }, [uniqueImages.length, currentProduct.video]);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number>(0);

  // Accordion toggles
  const [detailsOpen, setDetailsOpen] = useState<boolean>(true);
  const [shippingOpen, setShippingOpen] = useState<boolean>(false);

  // Cart action feedback & EMI modal
  const [addedToCartToast, setAddedToCartToast] = useState<boolean>(false);
  const [emiModalOpen, setEmiModalOpen] = useState<boolean>(false);

  // Real Reviews state with SSR initialReviews (sorted newest-first) + server API & localStorage sync
  const [reviews, setReviews] = useState<ReviewItem[]>(() =>
    sortReviewsNewestFirst(initialReviews)
  );
  const [writeReviewOpen, setWriteReviewOpen] = useState<boolean>(false);
  const [reviewSubmittedToast, setReviewSubmittedToast] = useState<boolean>(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  // New Review Form State
  const [formRating, setFormRating] = useState<number>(5);
  const [formHoverRating, setFormHoverRating] = useState<number>(0);
  const [formAuthor, setFormAuthor] = useState<string>("");
  const [formEmail, setFormEmail] = useState<string>("");
  const [formTitle, setFormTitle] = useState<string>("");
  const [formComment, setFormComment] = useState<string>("");
  const [formRecommend, setFormRecommend] = useState<boolean>(true);
  const [formError, setFormError] = useState<string>("");
  const [formMedia, setFormMedia] = useState<ReviewMedia[]>([]);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const [mediaUploadProgress, setMediaUploadProgress] = useState<number | null>(null);

  // Lightbox Modal for enlarged customer photos/videos
  const [activeMediaModal, setActiveMediaModal] = useState<{
    type: "image" | "video";
    url: string;
    author: string;
  } | null>(null);

  // Helpful votes state
  const [votedReviews, setVotedReviews] = useState<Record<string, boolean>>({});

  // Load real persisted reviews from server API (sorted newest-first) with localStorage fallback
  useEffect(() => {
    const storageKey = `lim_reviews_${product.id}`;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setReviews(sortReviewsNewestFirst(parsed));
        }
      }
    } catch {}

    // Sync with persistent server endpoint (authoritative source of truth)
    fetch(`/api/reviews?productId=${encodeURIComponent(product.id)}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.reviews)) {
          const sorted = sortReviewsNewestFirst(data.reviews as ReviewItem[]);
          setReviews(sorted);
          try {
            localStorage.setItem(storageKey, JSON.stringify(sorted));
          } catch {}
        }
      })
      .catch(() => {});
  }, [product.id]);

  // Handle Photo & Video Uploads (auto-compressed & uploaded straight to cloud media)
  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingMedia(true);
    setMediaUploadProgress(0);
    setFormError("");
    const fileList = Array.from(files);

    try {
      for (const file of fileList) {
        if (file.size > 100 * 1024 * 1024) {
          setFormError(`File ${file.name} is larger than the 100MB upload limit.`);
          continue;
        }

        const isVideo = isVideoFile(file);
        const isImage = isImageFile(file);

        if (!isVideo && !isImage) {
          setFormError(`Unsupported file type: ${file.name}. Please upload photos or videos.`);
          continue;
        }

        const result = await uploadProductMediaFile(file, {
          allowInlineFallback: false,
          onProgress: (pct) => setMediaUploadProgress(pct),
        });

        const item: ReviewMedia = {
          id: `media-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          type: result.isVideo ? "video" : "image",
          url: result.url,
          name: file.name,
        };
        setFormMedia((prev) => [...prev, item]);
      }
    } catch (err) {
      setFormError((err as Error).message || "Media upload failed. Please try a smaller file.");
    } finally {
      setIsUploadingMedia(false);
      setMediaUploadProgress(null);
      e.target.value = "";
    }
  };

  const handleRemoveMedia = (mediaId: string) => {
    setFormMedia((prev) => prev.filter((m) => m.id !== mediaId));
  };

  // Handle Quantity
  const handleDecrement = () => {
    if (quantity > 1) setQuantity((prev) => prev - 1);
  };
  const handleIncrement = () => {
    if (quantity < 10) setQuantity((prev) => prev + 1);
  };

  // Add to cart handler (opens cart drawer)
  const handleAddToCart = () => {
    addToCart({
      productId: product.id,
      slug: product.slug,
      title: currentProduct.title,
      variantId: selectedVariant.id,
      variantName: selectedVariant.name,
      price: selectedVariant.priceInINR,
      compareAtPrice: selectedVariant.compareAtPriceInINR,
      image: (uniqueImages.length > 0 ? uniqueImages[0] : null) || currentProduct.video || "/logo.png",
      quantity: quantity,
    }, true);
    setAddedToCartToast(true);
    setTimeout(() => setAddedToCartToast(false), 3500);
    openCart();
  };

  // Buy it now handler -> Navigate straight to Checkout WITHOUT opening cart drawer
  const handleBuyNow = (preferredPayment?: "emi") => {
    closeCart();
    addToCart({
      productId: product.id,
      slug: product.slug,
      title: currentProduct.title,
      variantId: selectedVariant.id,
      variantName: selectedVariant.name,
      price: selectedVariant.priceInINR,
      compareAtPrice: selectedVariant.compareAtPriceInINR,
      image: (uniqueImages.length > 0 ? uniqueImages[0] : null) || currentProduct.video || "/logo.png",
      quantity: quantity,
    }, false);
    if (typeof window !== "undefined") {
      try {
        if (preferredPayment === "emi") {
          sessionStorage.setItem("lim_preferred_payment", "emi");
        } else {
          sessionStorage.removeItem("lim_preferred_payment");
        }
      } catch {}
      window.location.href = "/checkout";
    } else {
      router.push("/checkout");
    }
  };

  const isSyncBoxProduct =
    product.id === "sync-box" ||
    product.slug === "sync-box" ||
    product.slug === "hdmi-sync-box" ||
    currentProduct.id === "sync-box";

  const calcMonthlyEmi = (principal: number, months: number, annualRatePct = 15) => {
    const r = annualRatePct / 12 / 100;
    return Math.round(
      (principal * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1)
    );
  };
  const syncBoxTotalINR = selectedVariant.priceInINR * quantity;
  const startingMonthlyEmi = calcMonthlyEmi(syncBoxTotalINR, 12);

  // Handle Review Submission with Photo/Video Media
  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAuthor.trim() || !formComment.trim() || !formTitle.trim()) {
      setFormError("Please fill in your name, review headline, and comments.");
      return;
    }

    setFormError("");
    setIsSubmittingReview(true);

    const createdAt = new Date().toISOString();
    const newReview: ReviewItem = {
      id: `rev-${Date.now()}`,
      author: formAuthor.trim(),
      rating: formRating,
      date: new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
      title: formTitle.trim(),
      comment: formComment.trim(),
      verified: true,
      helpfulCount: 0,
      media: formMedia,
    };

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          review: {
            ...newReview,
            productName: currentProduct.title,
            createdAt,
            email: user?.email || formEmail.trim() || undefined,
            source: "customer",
          },
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Could not save your review. Please try again.");
      }

      const nextReviews = sortReviewsNewestFirst(
        Array.isArray(data.reviews) && data.reviews.length > 0
          ? (data.reviews as ReviewItem[])
          : [data.review || newReview, ...reviews]
      );
      setReviews(nextReviews);

      try {
        localStorage.setItem(`lim_reviews_${product.id}`, JSON.stringify(nextReviews));
      } catch {}

      // Reset form and show success toast only after confirmed persistence
      setFormAuthor("");
      setFormEmail("");
      setFormTitle("");
      setFormComment("");
      setFormMedia([]);
      setFormRating(5);
      setWriteReviewOpen(false);
      setReviewSubmittedToast(true);
      setTimeout(() => setReviewSubmittedToast(false), 5000);
    } catch (err) {
      setFormError(
        (err as Error).message || "Failed to save review to server. Please try again."
      );
    } finally {
      setIsSubmittingReview(false);
    }
  };

  // Handle Helpful Upvote
  const handleHelpful = (reviewId: string) => {
    if (votedReviews[reviewId]) return;
    setReviews((prev) =>
      prev.map((r) =>
        r.id === reviewId ? { ...r, helpfulCount: r.helpfulCount + 1 } : r
      )
    );
    setVotedReviews((prev) => ({ ...prev, [reviewId]: true }));
    fetch("/api/reviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: product.id,
        action: "helpful",
        reviewId,
      }),
    }).catch(() => {});
  };

  // Calculate Average Rating strictly from real customer reviews
  const totalReviewsCount = reviews.length;
  const averageRating = totalReviewsCount > 0
    ? (
        reviews.reduce((acc, curr) => acc + curr.rating, 0) / totalReviewsCount
      ).toFixed(1)
    : null;

  // Gather all photos and videos uploaded by customers for this product
  const allCustomerMedia = reviews.flatMap((r) =>
    (r.media || []).map((m) => ({ ...m, author: r.author, rating: r.rating }))
  );

  return (
    <div className="min-h-screen bg-transparent text-black selection:bg-black selection:text-white flex flex-col pt-24 sm:pt-28">
      {/* Product Showcase Section */}
      <div className="flex-1 pb-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Breadcrumbs */}
          <nav aria-label="Breadcrumb" className="mb-6 flex items-center space-x-2 text-xs text-neutral-600 font-mono">
            <Link href="/" className="hover:text-black transition-colors">
              HOME
            </Link>
            <span>/</span>
            <Link href="/store" className="hover:text-black transition-colors">
              COLLECTION
            </Link>
            <span>/</span>
            <span className="text-black font-semibold truncate max-w-[200px] sm:max-w-none">
              {currentProduct.title}
            </span>
          </nav>

          {/* Product Primary Two-Column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-start">
            
            {/* Left Column: Media Stage (Image & Video) */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              
              {/* Main Media Showcase Display */}
              <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] md:min-h-[460px] lg:min-h-[500px] bg-neutral-900 rounded-2xl sm:rounded-3xl overflow-hidden border border-black/10 shadow-[0_12px_45px_rgba(0,0,0,0.12)] flex items-center justify-center">
                
                {/* Active Media Display: Video */}
                {activeMedia === "video" && currentProduct.video ? (
                  <div className="relative w-full h-full flex items-center justify-center bg-neutral-900">
                    <video
                      key={currentProduct.video}
                      src={currentProduct.video}
                      poster={uniqueImages[0] || undefined}
                      preload="auto"
                      autoPlay
                      loop
                      muted
                      playsInline
                      controls
                      onError={(e) => {
                        const fallbackVideo = PRODUCT_CATALOG[currentProduct.id]?.video;
                        const el = e.currentTarget;
                        if (fallbackVideo && el.getAttribute("src") !== fallbackVideo) {
                          el.src = fallbackVideo;
                          el.load();
                          el.play().catch(() => {});
                        }
                      }}
                      className="w-full h-full object-contain rounded-2xl sm:rounded-3xl"
                    />
                  </div>
                ) : (
                  /* Active Media Display: High-Res Image */
                  <div className="relative w-full h-full flex items-center justify-center bg-neutral-900">
                    {uniqueImages[selectedImageIndex]?.endsWith(".mp4") || uniqueImages[selectedImageIndex]?.startsWith("data:video/") ? (
                      <video
                        key={uniqueImages[selectedImageIndex]}
                        src={uniqueImages[selectedImageIndex]}
                        preload="auto"
                        autoPlay
                        loop
                        muted
                        playsInline
                        controls
                        onError={(e) => {
                          const fallbackVideo = PRODUCT_CATALOG[currentProduct.id]?.video;
                          const el = e.currentTarget;
                          if (fallbackVideo && el.getAttribute("src") !== fallbackVideo) {
                            el.src = fallbackVideo;
                            el.load();
                            el.play().catch(() => {});
                          }
                        }}
                        className="w-full h-full object-contain rounded-2xl sm:rounded-3xl"
                      />
                    ) : (
                      <Image
                        src={uniqueImages[selectedImageIndex] || uniqueImages[0] || "/logo.png"}
                        alt={currentProduct.title}
                        fill
                        priority
                        unoptimized={
                          (uniqueImages[selectedImageIndex] || uniqueImages[0] || "").startsWith("data:") ||
                          (uniqueImages[selectedImageIndex] || uniqueImages[0] || "").startsWith("http") ||
                          (uniqueImages[selectedImageIndex] || uniqueImages[0] || "").startsWith("/api/")
                        }
                        sizes="(max-width: 1024px) 100vw, 60vw"
                        className="object-contain rounded-2xl sm:rounded-3xl"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Media Thumbnails Switcher Row */}
              <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
                
                {/* Video Media Tab Button if video exists */}
                {currentProduct.video && (
                  <button
                    type="button"
                    onClick={() => setActiveMedia("video")}
                    className={cn(
                      "relative flex-shrink-0 w-24 h-20 rounded-xl overflow-hidden border transition-all duration-200 cursor-pointer flex flex-col items-center justify-center bg-white/80",
                      activeMedia === "video"
                        ? "border-black shadow-md ring-2 ring-black/40"
                        : "border-black/15 hover:border-black/40 opacity-75 hover:opacity-100"
                    )}
                  >
                    <div className="w-8 h-8 rounded-full bg-black/10 flex items-center justify-center mb-1 text-black">
                      <svg className="w-4 h-4 fill-current ml-0.5" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                    <span className="text-[10px] font-mono font-bold tracking-wider text-neutral-700 uppercase">
                      Video
                    </span>
                  </button>
                )}

                {/* Image Media Tab Buttons */}
                {uniqueImages.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setActiveMedia("image");
                      setSelectedImageIndex(idx);
                    }}
                    className={cn(
                      "relative flex-shrink-0 w-24 h-20 rounded-xl overflow-hidden border transition-all duration-200 cursor-pointer bg-white/80",
                      activeMedia === "image" && selectedImageIndex === idx
                        ? "border-black shadow-md ring-2 ring-black/40"
                        : "border-black/15 hover:border-black/40 opacity-75 hover:opacity-100"
                    )}
                  >
                    {imgUrl?.endsWith(".mp4") || imgUrl?.startsWith("data:video/") ? (
                      <video src={imgUrl} className="w-full h-full object-cover pointer-events-none" muted />
                    ) : (
                      <Image
                        src={imgUrl}
                        alt={`${currentProduct.title} view ${idx + 1}`}
                        fill
                        unoptimized={
                          imgUrl?.startsWith("data:") ||
                          imgUrl?.startsWith("http") ||
                          imgUrl?.startsWith("/api/")
                        }
                        className="object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Column: Title, Converted Price, Variants, Actions, Description */}
            <div className="lg:col-span-5 flex flex-col space-y-6">
              
              {/* Product Title */}
              <div>
                <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-black leading-tight font-sans">
                  {currentProduct.title}
                </h1>

                {/* Converted Dynamic Price matching uploaded reference */}
                <div className="mt-4 flex items-baseline gap-3">
                  <span className="text-2xl sm:text-3xl font-black text-black tracking-tight">
                    {formatPrice(selectedVariant.priceInINR)}
                  </span>
                  {selectedVariant.compareAtPriceInINR && selectedVariant.compareAtPriceInINR > selectedVariant.priceInINR && (
                    <span className="text-base sm:text-lg text-neutral-400 line-through">
                      {formatPrice(selectedVariant.compareAtPriceInINR)}
                    </span>
                  )}
                  <span className="text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-black text-white border border-black">
                    {currentProduct.badge}
                  </span>
                </div>

                {isSyncBoxProduct && (
                  <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-950">
                    <span className="font-bold text-emerald-700">EMI</span>
                    <span>
                      Available from <strong>₹{startingMonthlyEmi.toLocaleString("en-IN")}/mo</strong> (Credit/Debit Card &amp; Cardless EMI)
                    </span>
                    <button
                      type="button"
                      onClick={() => setEmiModalOpen(true)}
                      className="font-bold underline text-emerald-800 hover:text-black cursor-pointer"
                    >
                      View EMI plans
                    </button>
                  </div>
                )}
              </div>

              {/* Variants Selector Pills matching uploaded reference */}
              {(currentProduct.variants || []).length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <span className="block text-xs font-mono tracking-wider uppercase text-neutral-600 font-bold">
                    Select Option / Size:
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {currentProduct.variants.map((variant) => {
                      const isSelected = selectedVariant.id === variant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={cn(
                            "px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold tracking-wide transition-all duration-200 cursor-pointer shadow-xs border",
                            isSelected
                              ? "bg-black text-white border-black shadow-md scale-100 font-bold"
                              : "bg-white/80 text-black border-black/20 hover:border-black/50"
                          )}
                        >
                          {variant.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity Stepper & Add to Cart Row */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  
                  {/* Quantity Stepper Pill matching paper style `- 1 +` */}
                  <div className="flex items-center justify-between bg-white/80 border border-black/20 rounded-full px-3 py-2 w-32 shadow-xs">
                    <button
                      type="button"
                      onClick={handleDecrement}
                      disabled={quantity <= 1}
                      aria-label="Decrease quantity"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-600 hover:text-black hover:bg-black/5 active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                    >
                      −
                    </button>
                    <span className="text-sm font-black text-black select-none">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={handleIncrement}
                      disabled={quantity >= 10}
                      aria-label="Increase quantity"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-neutral-600 hover:text-black hover:bg-black/5 active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer transition-colors"
                    >
                      +
                    </button>
                  </div>

                  {/* Add to Cart Black Rounded Button */}
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    className="flex-1 bg-black hover:bg-neutral-800 text-white font-bold text-sm sm:text-base py-3 px-6 rounded-full border border-black/20 flex items-center justify-center gap-2.5 shadow-md transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <svg
                      className="w-4 h-4 text-white"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                      />
                    </svg>
                    <span>Add to cart</span>
                  </button>
                </div>

                {/* Buy it now Button */}
                <button
                  type="button"
                  onClick={() => handleBuyNow()}
                  className="w-full bg-black hover:bg-neutral-800 text-white font-extrabold text-sm sm:text-base py-3.5 px-6 rounded-full shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-all active:scale-[0.98] cursor-pointer text-center"
                >
                  Buy it now
                </button>

                {isSyncBoxProduct && (
                  <button
                    type="button"
                    onClick={() => handleBuyNow("emi")}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm sm:text-base py-3 px-6 rounded-full shadow-sm transition-all active:scale-[0.98] cursor-pointer text-center flex items-center justify-center gap-2"
                  >
                    <span>Pay with Easy EMI</span>
                    <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full">
                      From ₹{startingMonthlyEmi.toLocaleString("en-IN")}/mo
                    </span>
                  </button>
                )}
              </div>

              {/* Notification Toast for Add to Cart */}
              {addedToCartToast && (
                <div className="bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 rounded-xl p-3.5 text-xs sm:text-sm font-medium flex items-center justify-between animate-in fade-in duration-200">
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Added {quantity} × {currentProduct.title} ({selectedVariant.name}) to cart!
                  </span>
                  <button
                    type="button"
                    onClick={openCart}
                    className="underline font-bold hover:text-black cursor-pointer"
                  >
                    View Cart
                  </button>
                </div>
              )}

              {/* 8-Part Consumer-Electronics Branding Architecture */}
              <div className="pt-6 border-t border-black/10 space-y-5">
                
                {/* 1. One-Line Premium Headline */}
                <h2 className="text-xl sm:text-2xl font-black tracking-tight text-black leading-snug font-sans">
                  {currentProduct.headline}
                </h2>

                {/* 2. Short Emotional/Product Introduction */}
                <p className="text-sm sm:text-base text-neutral-800 leading-relaxed font-sans">
                  {currentProduct.introduction}
                </p>

                {/* 3. How It Works / Experience */}
                <div className="bg-white/85 border border-black/10 rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
                  <h3 className="text-xs sm:text-sm font-mono font-bold tracking-wider uppercase text-black flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-black" />
                    {currentProduct.experienceTitle}
                  </h3>
                  <div className="space-y-2 text-xs sm:text-sm text-neutral-700 leading-relaxed font-sans">
                    {(currentProduct.experienceContent || []).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                </div>

                {/* 4. Key Features */}
                <div className="space-y-3 pt-1">
                  <span className="block text-xs font-mono tracking-wider uppercase text-neutral-600 font-bold">
                    Key Features
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(currentProduct.keyFeatures || []).map((feat, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 bg-white/70 border border-black/10 rounded-xl px-3.5 py-2.5 text-xs text-neutral-900 font-semibold"
                      >
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. Perfect For */}
                <div className="space-y-2.5 pt-1">
                  <span className="block text-xs font-mono tracking-wider uppercase text-neutral-600 font-bold">
                    Perfect For
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(currentProduct.perfectFor || []).map((item, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1.5 rounded-full bg-white/80 border border-black/10 text-xs text-neutral-900 font-medium"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>

                {/* 8. Final LightinMotion Tagline Banner */}
                <div className="p-4 rounded-xl bg-white/80 border-l-4 border-black border-y border-r border-black/10 text-sm text-black">
                  <span className="font-black text-black not-italic font-mono">{currentProduct.title}</span>
                  <span className="text-neutral-400 mx-2">—</span>
                  <span className="italic text-neutral-700 font-medium">{currentProduct.tagline}</span>
                </div>
              </div>

              {/* Collapsible Accordions: 6. Technical Specifications & 7. What's Included */}
              <div className="border-t border-black/10 pt-2 space-y-2">
                
                {/* 6. Technical Specifications & 7. What's Included Accordion */}
                <div className="border-b border-black/10 py-3">
                  <button
                    type="button"
                    onClick={() => setDetailsOpen(!detailsOpen)}
                    className="w-full flex items-center justify-between text-base font-extrabold text-black hover:text-neutral-700 transition-colors cursor-pointer text-left py-1"
                  >
                    <span>Technical Specifications &amp; What&apos;s Included</span>
                    <span className="text-xl font-mono text-neutral-600">
                      {detailsOpen ? "−" : "+"}
                    </span>
                  </button>
                  {detailsOpen && (
                    <div className="pt-3 pb-2 text-xs sm:text-sm text-neutral-700 space-y-4 animate-in fade-in duration-150">
                      
                      {/* Specifications Table */}
                      <div>
                        <span className="text-xs font-bold text-black uppercase tracking-wider block mb-2 font-mono">
                          Technical Specifications:
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {(currentProduct.specs || []).map((spec, i) => (
                            <div key={i} className="flex flex-col bg-white/80 p-2.5 rounded-xl border border-black/10">
                              <span className="text-neutral-500 font-mono text-[10px] uppercase font-semibold">
                                {spec.label}
                              </span>
                              <span className="text-black font-bold mt-0.5">
                                {spec.value}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* 7. What's Included Checklist */}
                      <div className="pt-2 border-t border-black/5">
                        <span className="text-xs font-bold text-black uppercase tracking-wider block mb-2 font-mono">
                          What&apos;s Included:
                        </span>
                        <ul className="text-xs text-neutral-800 space-y-1.5 list-none">
                          {(currentProduct.whatsInTheBox || []).map((item, i) => (
                            <li key={i} className="flex items-center gap-2">
                              <span className="text-black font-bold">✓</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>

                {/* Shipping & Returns Accordion */}
                <div className="border-b border-black/10 py-3">
                  <button
                    type="button"
                    onClick={() => setShippingOpen(!shippingOpen)}
                    className="w-full flex items-center justify-between text-base font-extrabold text-black hover:text-neutral-700 transition-colors cursor-pointer text-left py-1"
                  >
                    <span>Shipping & Returns</span>
                    <span className="text-xl font-mono text-neutral-600">
                      {shippingOpen ? "−" : "+"}
                    </span>
                  </button>
                  {shippingOpen && (
                    <div className="pt-3 pb-2 text-xs sm:text-sm text-neutral-700 space-y-2 animate-in fade-in duration-150">
                      {product.shippingInfo.map((info, i) => (
                        <p key={i} className="flex items-center gap-2">
                          <span className="text-emerald-600 font-bold">✓</span>
                          <span>{info}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>

              </div>

            </div>
          </div>

          {/* ============================================================== */}
          {/* CUSTOMER REVIEWS SECTION (Visible after scrolling down) */}
          {/* ============================================================== */}
          <section id="reviews" className="mt-28 sm:mt-36 pt-16 border-t border-black/10">
            
            {/* Reviews Header & Summary Bar */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-10 border-b border-black/10">
              <div>
                <span className="text-xs font-mono font-bold uppercase tracking-[0.2em] text-neutral-600 block mb-2">
                  VERIFIED FEEDBACK
                </span>
                <h2 className="text-3xl sm:text-4xl font-black text-black tracking-tight">
                  Customer Reviews
                </h2>
                
                {/* Overall Stars & Stats */}
                <div className="flex items-center gap-3 mt-3">
                  {totalReviewsCount > 0 ? (
                    <>
                      <div className="flex text-amber-500 text-lg">
                        {"★".repeat(Math.round(Number(averageRating) || 5))}
                      </div>
                      <span className="text-lg font-black text-black">
                        {averageRating}
                      </span>
                      <span className="text-xs text-neutral-600 font-sans font-medium">
                        based on {totalReviewsCount} {totalReviewsCount === 1 ? "review" : "reviews"}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-neutral-600 font-sans font-medium">
                      No reviews yet • Be the first verified customer to review and share your setup!
                    </span>
                  )}
                </div>
              </div>

              {/* "Write a Review" Action Button */}
              <div>
                <button
                  type="button"
                  onClick={() => setWriteReviewOpen(!writeReviewOpen)}
                  className="bg-black hover:bg-neutral-800 text-white font-extrabold text-xs sm:text-sm py-3 px-6 rounded-full shadow-md transition-all active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <svg
                    className="w-4 h-4 text-white"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                  <span>{writeReviewOpen ? "Close Form" : "Write a Review"}</span>
                </button>
              </div>
            </div>

            {/* Customer Photos & Videos Gallery Strip */}
            {allCustomerMedia.length > 0 && (
              <div className="mt-8 bg-white/80 border border-black/10 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="text-base">📸</span>
                    <h3 className="text-sm font-bold text-black uppercase tracking-wider font-mono">
                      Customer Photos & Videos ({allCustomerMedia.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-neutral-500 font-medium">Real buyer setups</span>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
                  {allCustomerMedia.map((m) => (
                    <div
                      key={m.id}
                      onClick={() => setActiveMediaModal({ type: m.type, url: m.url, author: m.author })}
                      className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-xl overflow-hidden bg-neutral-100 border border-black/10 shrink-0 cursor-pointer group hover:opacity-90 transition-opacity"
                    >
                      {m.type === "video" ? (
                        <div className="w-full h-full relative bg-neutral-900 flex items-center justify-center">
                          <video src={m.url} className="w-full h-full object-cover opacity-80" muted />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <span className="w-8 h-8 rounded-full bg-white/90 text-black flex items-center justify-center text-xs shadow-md">▶</span>
                          </div>
                        </div>
                      ) : (
                        <img src={m.url} alt={m.name || "Customer photo"} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      )}
                      <div className="absolute bottom-1.5 left-1.5 bg-black/70 backdrop-blur-xs text-white text-[9px] px-1.5 py-0.5 rounded font-mono truncate max-w-[90%]">
                        {m.author}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Notification Toast for Review Submitted */}
            {reviewSubmittedToast && (
              <div className="my-6 bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 rounded-2xl p-4 text-sm font-medium flex items-center gap-3 animate-in fade-in">
                <span className="w-3 h-3 rounded-full bg-emerald-500 shrink-0" />
                <span>
                  Thank you for your review! Your feedback and setup photos have been posted below.
                </span>
              </div>
            )}

            {/* Interactive "Write a Review" Form Container with Photo & Video Upload */}
            {writeReviewOpen && !user && (
              <div className="my-8 bg-white/95 border border-black/15 rounded-2xl p-6 sm:p-8 shadow-xl max-w-2xl">
                <h3 className="text-xl font-black text-black">Sign in to Write a Review</h3>
                <p className="text-xs sm:text-sm text-neutral-600 mt-1.5 leading-relaxed">
                  Sign in with Google or email to share your review on LightinMotion.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => openAuthModal("signin")}
                    className="px-5 py-2.5 rounded-full bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    Sign In / Continue with Google
                  </button>
                  <button
                    type="button"
                    onClick={() => setWriteReviewOpen(false)}
                    className="px-4 py-2.5 rounded-full border border-black/15 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {writeReviewOpen && user && (
              <form
                onSubmit={handleReviewSubmit}
                className="my-8 bg-white/95 border border-black/15 rounded-2xl p-6 sm:p-8 shadow-xl max-w-2xl animate-in fade-in zoom-in-98 duration-200"
              >
                <div className="mb-6">
                  <h3 className="text-xl font-black text-black">Write Your Honest Review</h3>
                  <p className="text-xs text-neutral-600 mt-1">
                    Share your experience and photos/videos with {product.title}. Your feedback helps fellow customers!
                  </p>
                </div>

                {formError && (
                  <div className="mb-4 text-xs font-semibold text-rose-700 bg-rose-500/10 p-3 rounded-lg border border-rose-500/20">
                    {formError}
                  </div>
                )}

                <div className="space-y-4">
                  {/* Interactive Star Rating Selector */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1.5 font-bold">
                      Your Overall Rating *
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setFormHoverRating(star)}
                          onMouseLeave={() => setFormHoverRating(0)}
                          onClick={() => setFormRating(star)}
                          className="text-2xl sm:text-3xl transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                        >
                          <span
                            className={
                              (formHoverRating || formRating) >= star
                                ? "text-amber-500"
                                : "text-neutral-300"
                            }
                          >
                            ★
                          </span>
                        </button>
                      ))}
                      <span className="ml-3 text-xs font-mono text-neutral-600 font-semibold">
                        {formRating === 5
                          ? "5 / 5 (Excellent)"
                          : formRating === 4
                          ? "4 / 5 (Very Good)"
                          : formRating === 3
                          ? "3 / 5 (Average)"
                          : formRating === 2
                          ? "2 / 5 (Fair)"
                          : "1 / 5 (Poor)"}
                      </span>
                    </div>
                  </div>

                  {/* Name & Email inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1 font-bold">
                        Your Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={formAuthor}
                        onChange={(e) => setFormAuthor(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        className="w-full bg-white border border-black/15 rounded-xl px-4 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none focus:border-black transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1 font-bold">
                        Email Address (Private) *
                      </label>
                      <input
                        type="email"
                        required
                        readOnly
                        value={user.email}
                        className="w-full bg-neutral-100 border border-black/15 rounded-xl px-4 py-2.5 text-sm text-neutral-700 outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {/* Review Headline Title */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1 font-bold">
                      Review Title / Headline *
                    </label>
                    <input
                      type="text"
                      required
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder="e.g. Mind-blowing ambient effect, highly recommended!"
                      className="w-full bg-white border border-black/15 rounded-xl px-4 py-2.5 text-sm text-black placeholder:text-neutral-400 outline-none focus:border-black transition-colors"
                    />
                  </div>

                  {/* Review Comments Textarea */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1 font-bold">
                      Your Honest Review *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={formComment}
                      onChange={(e) => setFormComment(e.target.value)}
                      placeholder="Tell us what you liked about the lighting, how easy the setup was, or how it looks in your room..."
                      className="w-full bg-white border border-black/15 rounded-xl px-4 py-3 text-sm text-black placeholder:text-neutral-400 outline-none focus:border-black transition-colors resize-y"
                    />
                  </div>

                  {/* Upload Photos or Videos of Product */}
                  <div>
                    <label className="block text-xs font-mono uppercase tracking-wider text-neutral-700 mb-1.5 font-bold">
                      Add Product Photos or Videos (Optional)
                    </label>
                    <input
                      type="file"
                      id="review-media-upload"
                      accept="image/*,video/*"
                      multiple
                      onChange={handleMediaUpload}
                      className="hidden"
                    />
                    <label
                      htmlFor="review-media-upload"
                      className="border-2 border-dashed border-neutral-300 hover:border-black rounded-xl p-4 flex flex-col items-center justify-center cursor-pointer bg-neutral-50/80 hover:bg-neutral-100 transition-colors group"
                    >
                      <div className="flex items-center gap-2 text-neutral-700 font-bold text-xs">
                        <span className="text-base group-hover:scale-110 transition-transform">📷</span>
                        <span>
                          {isUploadingMedia
                            ? `Optimizing & uploading to cloud${mediaUploadProgress !== null ? ` (${mediaUploadProgress}%)` : "..."}`
                            : "Click to upload photos or videos of your setup"}
                        </span>
                      </div>
                      <span className="text-[11px] text-neutral-500 mt-0.5">
                        Supports PNG, JPG, MP4, MOV, WEBM (auto-compressed for fast streaming)
                      </span>
                    </label>

                    {/* Previews of Uploaded Media */}
                    {formMedia.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 mt-3">
                        {formMedia.map((media) => (
                          <div
                            key={media.id}
                            className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-lg overflow-hidden border border-black/15 bg-neutral-100 group"
                          >
                            {media.type === "video" ? (
                              <div className="w-full h-full relative bg-neutral-900 flex items-center justify-center">
                                <video src={media.url} className="w-full h-full object-cover" muted />
                                <span className="absolute bottom-1 left-1 text-[9px] bg-black/70 text-white px-1 rounded font-mono">
                                  VIDEO
                                </span>
                              </div>
                            ) : (
                              <img src={media.url} alt="upload preview" className="w-full h-full object-cover" />
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveMedia(media.id)}
                              className="absolute top-1 right-1 w-5 h-5 bg-black/80 hover:bg-black text-white rounded-full flex items-center justify-center text-[10px] font-bold shadow-md cursor-pointer"
                              aria-label="Remove uploaded media"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Would you recommend toggle */}
                  <div className="flex items-center gap-3 pt-1">
                    <span className="text-xs text-neutral-700 font-semibold">
                      Would you recommend this product?
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormRecommend(true)}
                      className={cn(
                        "text-xs px-3 py-1 rounded-full border transition-colors cursor-pointer",
                        formRecommend
                          ? "bg-emerald-500/20 text-emerald-800 border-emerald-500/50 font-bold"
                          : "text-neutral-600 border-black/15 hover:border-black/30"
                      )}
                    >
                      ✓ Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormRecommend(false)}
                      className={cn(
                        "text-xs px-3 py-1 rounded-full border transition-colors cursor-pointer",
                        !formRecommend
                          ? "bg-rose-500/20 text-rose-800 border-rose-500/50 font-bold"
                          : "text-neutral-600 border-black/15 hover:border-black/30"
                      )}
                    >
                      ✕ No
                    </button>
                  </div>

                  {/* Submit Button */}
                  <div className="pt-3 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setWriteReviewOpen(false)}
                      className="px-5 py-2.5 rounded-full text-xs font-semibold text-neutral-600 hover:text-black transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingReview || isUploadingMedia}
                      className="bg-black hover:bg-neutral-800 text-white font-bold text-xs sm:text-sm py-2.5 px-6 rounded-full shadow-md transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      {isUploadingMedia ? "Uploading Media..." : isSubmittingReview ? "Submitting..." : "Submit Review"}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* List of Verified Reviews */}
            <div className="mt-8 space-y-6">
              {reviews.length === 0 ? (
                <div className="text-center py-14 px-6 bg-white/70 border border-black/10 rounded-2xl shadow-xs space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-full bg-neutral-100 flex items-center justify-center text-xl">
                    📸
                  </div>
                  <h4 className="text-base font-bold text-black">No reviews yet</h4>
                  <p className="text-xs text-neutral-500 max-w-md mx-auto">
                    Have you purchased this product? Be the first verified customer to share your setup, photos, and experience!
                  </p>
                  <button
                    type="button"
                    onClick={() => setWriteReviewOpen(true)}
                    className="mt-2 inline-flex items-center gap-2 px-5 py-2 rounded-full bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors cursor-pointer"
                  >
                    <span>Write the First Review</span>
                    <span>✍️</span>
                  </button>
                </div>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white/85 border border-black/10 rounded-2xl p-6 sm:p-7 shadow-[0_4px_24px_rgba(0,0,0,0.06)] space-y-3.5 hover:border-black/25 transition-colors"
                  >
                    {/* Reviewer Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        {/* Avatar */}
                        <div className="w-9 h-9 rounded-full bg-black/10 border border-black/15 flex items-center justify-center text-xs font-bold text-black font-mono">
                          {rev.author.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-sm text-black">
                              {rev.author}
                            </span>
                            {rev.verified && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
                                ✓ Verified Buyer
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-neutral-500 font-sans">
                            {rev.date}
                          </span>
                        </div>
                      </div>

                      {/* Star Rating */}
                      <div className="flex text-amber-500 text-sm">
                        {"★".repeat(rev.rating)}
                        <span className="text-neutral-300">
                          {"★".repeat(5 - rev.rating)}
                        </span>
                      </div>
                    </div>

                    {/* Review Title & Body */}
                    <div>
                      {rev.title && (
                        <h4 className="text-base font-extrabold text-black">
                          {rev.title}
                        </h4>
                      )}
                      <p className={rev.title ? "mt-1.5 text-sm text-neutral-700 leading-relaxed font-sans" : "text-sm text-neutral-700 leading-relaxed font-sans"}>
                        {rev.comment}
                      </p>
                    </div>

                    {/* Customer Photos & Videos for this review */}
                    {rev.media && rev.media.length > 0 && (
                      <div className="pt-2">
                        <span className="text-[11px] font-mono font-semibold text-neutral-500 uppercase tracking-wider block mb-2">
                          Attached Photos & Videos ({rev.media.length})
                        </span>
                        <div className="flex flex-wrap gap-2.5">
                          {rev.media.map((m) => (
                            <div
                              key={m.id}
                              onClick={() => setActiveMediaModal({ type: m.type, url: m.url, author: rev.author })}
                              className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-neutral-100 border border-black/10 cursor-pointer group shadow-2xs hover:border-black/30 transition-colors"
                            >
                              {m.type === "video" ? (
                                <div className="w-full h-full relative bg-gradient-to-br from-neutral-800 via-neutral-900 to-black flex flex-col items-center justify-center gap-1 group-hover:from-neutral-700 transition-colors">
                                  <span className="w-7 h-7 rounded-full bg-white/95 text-black flex items-center justify-center text-[10px] shadow-sm pl-0.5">▶</span>
                                  <span className="text-[8px] font-mono uppercase tracking-widest text-white/75">Video</span>
                                </div>
                              ) : (
                                <img
                                  src={m.url}
                                  alt={m.name || "Customer photo"}
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Helpful Button */}
                    <div className="pt-2 flex items-center gap-3 text-xs text-neutral-500 border-t border-black/5">
                      <button
                        type="button"
                        onClick={() => handleHelpful(rev.id)}
                        disabled={votedReviews[rev.id]}
                        className={cn(
                          "flex items-center gap-1.5 hover:text-black transition-colors cursor-pointer",
                          votedReviews[rev.id] ? "text-emerald-700 font-bold" : ""
                        )}
                      >
                        <svg
                          className="w-3.5 h-3.5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"
                          />
                        </svg>
                        <span>
                          {votedReviews[rev.id]
                            ? `Helpful (${rev.helpfulCount})`
                            : `Helpful (${rev.helpfulCount})`}
                        </span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

          </section>

          {/* ============================================================== */}
          {/* RELATED PRODUCTS ("You May Also Like") */}
          {/* ============================================================== */}
          <section className="mt-24 sm:mt-32 pt-16 border-t border-black/10">
            <div className="text-center mb-12">
              <span className="text-xs font-mono font-bold tracking-[0.2em] uppercase text-neutral-600">
                COMPLETE YOUR LIGHTING ECOSYSTEM
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-black mt-2">
                You May Also Like
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {relatedProducts.map((rel) => {
                const relImages = (rel.images || []).filter((img, idx, arr) => arr.indexOf(img) === idx);
                const primaryMedia = (relImages.length > 0 ? relImages[0] : null) || rel.video;
                const isVideo = primaryMedia?.endsWith(".mp4") || primaryMedia?.startsWith("data:video/") || (relImages.length === 0 && !!rel.video);

                return (
                  <Link
                    key={rel.id}
                    href={`/products/${rel.slug}`}
                    prefetch={true}
                    className="bg-white/85 rounded-2xl p-4 border border-black/10 shadow-[0_4px_24px_rgba(0,0,0,0.06)] hover:border-black/30 hover:shadow-[0_12px_36px_rgba(0,0,0,0.12)] transition-all duration-300 group flex flex-col justify-between"
                  >
                    <div className="relative w-full aspect-[4/3] rounded-xl overflow-hidden bg-neutral-100 mb-3 border border-black/5">
                      {isVideo ? (
                        <video
                          src={primaryMedia}
                          autoPlay
                          loop
                          muted
                          playsInline
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <Image
                          src={primaryMedia || "/logo.png"}
                          alt={rel.title}
                          fill
                          unoptimized={
                            primaryMedia?.startsWith("data:") ||
                            primaryMedia?.startsWith("http") ||
                            primaryMedia?.startsWith("/api/")
                          }
                          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-black group-hover:text-neutral-700 transition-colors line-clamp-1">
                        {rel.title}
                      </h3>
                      <p className="text-base font-black text-black">
                        {formatPrice(rel.basePriceInINR)}
                      </p>
                    </div>
                    <div className="mt-3 w-full py-2 bg-black group-hover:bg-neutral-800 text-white text-xs font-bold rounded-lg text-center transition-colors">
                      View Product
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>

          {/* Watch. Explore. Choose. Reels Showcase Section */}
          <ReelsShowcase className="mt-16 sm:mt-24 border-t border-black/10" />

        </div>
      </div>

            {/* Customer Photos & Videos Lightbox Modal */}
      {activeMediaModal && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setActiveMediaModal(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] bg-neutral-900 rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center justify-center border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveMediaModal(null)}
              className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center font-bold text-sm cursor-pointer transition-colors shadow-lg"
              aria-label="Close enlarged preview"
            >
              ✕
            </button>
            {activeMediaModal.type === "video" ? (
              <video
                key={activeMediaModal.url}
                src={toFreeCdnAssetUrl(activeMediaModal.url)}
                preload="auto"
                controls
                autoPlay
                playsInline
                onError={(e) => {
                  const fallback = toLocalAssetFallback(e.currentTarget.currentSrc || e.currentTarget.src);
                  if (fallback && fallback !== e.currentTarget.src && !e.currentTarget.dataset.fallbackApplied) {
                    e.currentTarget.dataset.fallbackApplied = "1";
                    e.currentTarget.src = fallback;
                  }
                }}
                onCanPlay={(e) => {
                  const vid = e.currentTarget;
                  if (vid.paused) {
                    vid.play().catch(() => {
                      vid.muted = true;
                      vid.play().catch(() => {});
                    });
                  }
                }}
                className="max-h-[75vh] w-auto max-w-full rounded-lg"
              />
            ) : (
              <img
                src={activeMediaModal.url}
                alt="Enlarged customer photo"
                className="max-h-[75vh] w-auto max-w-full object-contain rounded-lg"
              />
            )}
            <div className="w-full bg-black/80 text-white px-5 py-3 text-xs flex items-center justify-between font-mono border-t border-white/10">
              <span className="font-bold">Setup Photo / Video by {activeMediaModal.author}</span>
              <span className="text-emerald-400">✓ Verified Customer Setup</span>
            </div>
          </div>
        </div>
      )}

      {/* Interactive EMI Plans Modal for HDMI Sync Box */}
      {isSyncBoxProduct && emiModalOpen && (
        <div
          onClick={() => setEmiModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-black/15 shadow-2xl overflow-hidden text-black"
          >
            <div className="px-6 py-4 bg-neutral-950 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold">Easy EMI Options</h3>
                <p className="text-[11px] text-neutral-300 mt-0.5">
                  {currentProduct.title} ({selectedVariant.name}) • ₹{syncBoxTotalINR.toLocaleString("en-IN")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmiModalOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl border border-neutral-200 overflow-hidden divide-y divide-neutral-200 text-xs">
                <div className="grid grid-cols-3 bg-neutral-50 px-3.5 py-2 font-bold text-neutral-600 uppercase text-[10px]">
                  <span>Tenure</span>
                  <span>Monthly EMI</span>
                  <span className="text-right">Est. Total</span>
                </div>
                {[3, 6, 9, 12].map((months) => {
                  const monthly = calcMonthlyEmi(syncBoxTotalINR, months);
                  const totalCost = monthly * months;
                  return (
                    <div key={months} className="grid grid-cols-3 px-3.5 py-2.5 items-center">
                      <span className="font-bold text-black">{months} Months</span>
                      <span className="font-extrabold text-emerald-700">
                        ₹{monthly.toLocaleString("en-IN")}/mo
                      </span>
                      <span className="text-right text-neutral-600">
                        ₹{totalCost.toLocaleString("en-IN")}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-neutral-600 space-y-1 bg-neutral-50 p-3 rounded-xl border border-neutral-200/80">
                <p className="font-semibold text-neutral-800">Supported via Razorpay EMI at Checkout:</p>
                <p>• Credit Card EMI (HDFC, ICICI, SBI, Axis, Kotak, Citibank, Amex &amp; more)</p>
                <p>• Debit Card &amp; Cardless EMI where eligible on your bank/account</p>
                <p className="text-[10px] text-neutral-500 pt-0.5">
                  Final interest rate (typically ~14–16% p.a. or No-Cost promo if offered by your bank) is shown inside Razorpay Checkout before you pay.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEmiModalOpen(false);
                  handleBuyNow("emi");
                }}
                className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer transition-colors"
              >
                Continue to Checkout with EMI →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Closing Container */}
    </div>
  );
};

export default ProductDetailView;
