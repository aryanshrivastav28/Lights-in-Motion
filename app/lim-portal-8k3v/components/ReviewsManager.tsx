"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import type { DetailedProduct, ReviewMedia } from "@/lib/data/product-catalog";
import type { ExtendedReviewItem } from "@/lib/data/reviews-seed";
import {
  isImageFile,
  isVideoFile,
  uploadProductMediaFile,
} from "@/lib/utils/catalog-sync";
import { sortReviewsNewestFirst } from "@/lib/utils/review-sort";

interface ReviewsManagerProps {
  products: DetailedProduct[];
  onCountChange?: (count: number) => void;
}

const DEFAULT_DATE = () =>
  new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

export const ReviewsManager: React.FC<ReviewsManagerProps> = ({
  products,
  onCountChange,
}) => {
  const [reviews, setReviews] = useState<ExtendedReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [productFilter, setProductFilter] = useState<string>("all");
  const [mediaFilter, setMediaFilter] = useState<"all" | "with-media" | "text-only">("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | "customer">("all");
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal & Form State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<ExtendedReviewItem | null>(null);
  const [formProductId, setFormProductId] = useState("monitor-backlight");
  const [formAuthor, setFormAuthor] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formDate, setFormDate] = useState(DEFAULT_DATE());
  const [formRating, setFormRating] = useState(5);
  const [formTitle, setFormTitle] = useState("");
  const [formComment, setFormComment] = useState("");
  const [formVerified, setFormVerified] = useState(true);
  const [formMedia, setFormMedia] = useState<ReviewMedia[]>([]);
  const [mediaUrlInput, setMediaUrlInput] = useState("");
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [modalFeedback, setModalFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Preview lightbox for images/videos inside Admin
  const [previewMedia, setPreviewMedia] = useState<{
    type: "image" | "video";
    url: string;
    author: string;
  } | null>(null);

  const productOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.title);
    }
    if (!map.has("monitor-backlight")) map.set("monitor-backlight", "LightinMotion Monitor Backlight");
    if (!map.has("tv-backlight")) map.set("tv-backlight", "LightinMotion TV Backlight");
    if (!map.has("bar-lights")) map.set("bar-lights", "LightinMotion Bar Lights");
    if (!map.has("sync-box")) map.set("sync-box", "LightinMotion HDMI 2.1 Sync Box Hub");
    map.set("store", "LIGHTINMOTION Store (Storewide)");
    return Array.from(map.entries()).map(([id, title]) => ({ id, title }));
  }, [products]);

  const productNameMap = useMemo(() => {
    const rec: Record<string, string> = {};
    for (const opt of productOptions) {
      rec[opt.id] = opt.title;
    }
    return rec;
  }, [productOptions]);

  const loadReviews = useCallback(async () => {
    try {
      const res = await fetch("/api/reviews", { cache: "no-store" });
      const data = await res.json();
      if (data?.success && Array.isArray(data.allReviews)) {
        const sorted = sortReviewsNewestFirst(data.allReviews as ExtendedReviewItem[]);
        setReviews(sorted);
        onCountChange?.(sorted.length);
      }
    } catch {
      setStatusBanner({ type: "error", text: "Failed to load reviews from cloud database." });
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const isCustomerUploaded = useCallback(
    (r: ExtendedReviewItem) => r.source === "customer" || String(r.id || "").startsWith("rev-"),
    []
  );

  const filteredReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortReviewsNewestFirst(reviews).filter((r) => {
      const pid = r.productId || "store";
      if (productFilter !== "all" && pid !== productFilter) return false;
      if (sourceFilter === "customer" && !isCustomerUploaded(r)) return false;
      const hasMedia = Array.isArray(r.media) && r.media.length > 0;
      if (mediaFilter === "with-media" && !hasMedia) return false;
      if (mediaFilter === "text-only" && hasMedia) return false;
      if (!q) return true;
      return (
        r.author.toLowerCase().includes(q) ||
        (r.title || "").toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q) ||
        (r.location || "").toLowerCase().includes(q) ||
        (r.customerEmail || "").toLowerCase().includes(q) ||
        (productNameMap[pid] || pid).toLowerCase().includes(q)
      );
    });
  }, [reviews, productFilter, mediaFilter, sourceFilter, searchQuery, productNameMap, isCustomerUploaded]);

  const stats = useMemo(() => {
    const total = reviews.length;
    const withMedia = reviews.filter((r) => r.media && r.media.length > 0).length;
    const avg =
      total > 0
        ? (reviews.reduce((sum, r) => sum + (Number(r.rating) || 5), 0) / total).toFixed(2)
        : "5.00";
    return { total, withMedia, avg };
  }, [reviews]);

  const openAddModal = () => {
    setEditingReview(null);
    setFormProductId(productFilter !== "all" ? productFilter : "monitor-backlight");
    setFormAuthor("");
    setFormLocation("");
    setFormDate(DEFAULT_DATE());
    setFormRating(5);
    setFormTitle("");
    setFormComment("");
    setFormVerified(true);
    setFormMedia([]);
    setMediaUrlInput("");
    setModalFeedback(null);
    setUploadProgress(null);
    setModalOpen(true);
  };

  const openEditModal = (rev: ExtendedReviewItem) => {
    setEditingReview(rev);
    setFormProductId(rev.productId || "store");
    setFormAuthor(rev.author || "");
    setFormLocation(rev.location || "");
    setFormDate(rev.date || DEFAULT_DATE());
    setFormRating(Number(rev.rating) || 5);
    setFormTitle(rev.title || "");
    setFormComment(rev.comment || "");
    setFormVerified(rev.verified !== false);
    setFormMedia(Array.isArray(rev.media) ? [...rev.media] : []);
    setMediaUrlInput("");
    setModalFeedback(null);
    setUploadProgress(null);
    setModalOpen(true);
  };

  const handleUploadMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingMedia(true);
    setUploadProgress(0);
    setModalFeedback({
      type: "info",
      text: `Uploading ${files.length} file${files.length > 1 ? "s" : ""}...`,
    });

    const added: ReviewMedia[] = [];
    const errors: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const videoCandidate = isVideoFile(file);
      const imageCandidate = isImageFile(file);

      if (!videoCandidate && !imageCandidate) {
        errors.push(`"${file.name}" is not a supported image or video file.`);
        continue;
      }

      if (videoCandidate && file.size > 100 * 1024 * 1024) {
        errors.push(`"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)}MB (max 100MB).`);
        continue;
      }

      setUploadProgress(0);
      setModalFeedback({
        type: "info",
        text: `Uploading "${file.name}" (${videoCandidate ? "video" : "photo"})...`,
      });

      try {
        const res = await uploadProductMediaFile(file, {
          allowInlineFallback: false,
          onProgress: (pct) => setUploadProgress(pct),
        });
        added.push({
          id: `rev-media-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: res.isVideo ? "video" : "image",
          url: res.url,
          name: file.name,
        });
      } catch (err) {
        errors.push(
          `Failed to upload "${file.name}": ${(err as Error).message || "Network or server error"}`
        );
      }
    }

    if (added.length > 0) {
      setFormMedia((prev) => [...prev, ...added]);
    }

    if (errors.length > 0) {
      setModalFeedback({ type: "error", text: errors.join(" ") });
    } else if (added.length > 0) {
      setModalFeedback({
        type: "success",
        text: `Uploaded ${added.length} file${added.length > 1 ? "s" : ""}. Click "${
          editingReview ? "Save Changes" : "Publish Review"
        }" below to save.`,
      });
    } else {
      setModalFeedback(null);
    }

    setUploadProgress(null);
    setIsUploadingMedia(false);
    e.target.value = "";
  };

  const handleAddMediaUrl = (forcedType?: "image" | "video") => {
    const clean = mediaUrlInput.trim();
    if (!clean) return;
    const inferredVideo =
      forcedType === "video" ||
      /\.(mp4|webm|mov|m4v)(\?|$)/i.test(clean) ||
      clean.startsWith("data:video/");

    setFormMedia((prev) => [
      ...prev,
      {
        id: `rev-url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: inferredVideo ? "video" : "image",
        url: clean,
        name: inferredVideo ? "Customer Video" : "Customer Photo",
      },
    ]);
    setMediaUrlInput("");
  };

  const handleRemoveMedia = (id: string) => {
    setFormMedia((prev) => prev.filter((m) => m.id !== id));
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formAuthor.trim() || !formComment.trim()) {
      setModalFeedback({ type: "error", text: "Author name and review comment are required." });
      return;
    }

    setIsSaving(true);
    setModalFeedback(null);
    setStatusBanner(null);

    try {
      const selectedName = productNameMap[formProductId] || formProductId;
      if (editingReview) {
        const res = await fetch("/api/reviews", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reviewId: editingReview.id,
            currentProductId: editingReview.productId || "store",
            targetProductId: formProductId,
            updates: {
              author: formAuthor.trim(),
              location: formLocation.trim() || undefined,
              date: formDate.trim() || DEFAULT_DATE(),
              rating: formRating,
              title: formTitle.trim(),
              comment: formComment.trim(),
              verified: formVerified,
              media: formMedia,
              productName: selectedName,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to update review");
        }
        if (Array.isArray(data.allReviews)) {
          setReviews(data.allReviews);
          onCountChange?.(data.allReviews.length);
        } else {
          await loadReviews();
        }
        setStatusBanner({ type: "success", text: `Updated review by ${formAuthor.trim()}.` });
      } else {
        const res = await fetch("/api/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId: formProductId,
            review: {
              author: formAuthor.trim(),
              location: formLocation.trim() || undefined,
              date: formDate.trim() || DEFAULT_DATE(),
              rating: formRating,
              title: formTitle.trim(),
              comment: formComment.trim(),
              verified: formVerified,
              media: formMedia,
              productName: selectedName,
            },
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Failed to create review");
        }
        if (Array.isArray(data.allReviews)) {
          setReviews(data.allReviews);
          onCountChange?.(data.allReviews.length);
        } else {
          await loadReviews();
        }
        setStatusBanner({ type: "success", text: `Added new review by ${formAuthor.trim()}.` });
      }

      setModalOpen(false);
      setEditingReview(null);
    } catch (err) {
      setModalFeedback({
        type: "error",
        text: (err as Error).message || "Failed to save review.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteReview = async (rev: ExtendedReviewItem) => {
    if (!confirm(`Delete review by "${rev.author}"? This removes it from the live website.`)) {
      return;
    }

    setDeletingId(rev.id);
    setStatusBanner(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewId: rev.id,
          productId: rev.productId || "store",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Failed to delete review");
      }
      if (Array.isArray(data.allReviews)) {
        setReviews(data.allReviews);
        onCountChange?.(data.allReviews.length);
      } else {
        setReviews((prev) => prev.filter((r) => r.id !== rev.id));
      }
      setStatusBanner({ type: "success", text: `Deleted review by ${rev.author}.` });
    } catch (err) {
      setStatusBanner({
        type: "error",
        text: (err as Error).message || "Failed to delete review.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="p-5 sm:p-7 max-w-[1440px] mx-auto w-full space-y-5 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-bold text-[#1a1a1a]">Customer Reviews</h1>
          <p className="text-xs text-[#616161] mt-0.5">
            Edit existing uploaded reviews, attach customer photos &amp; videos, or manually add new verified reviews.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              loadReviews();
            }}
            className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#f5f5f5] border border-[#d4d4d4] text-[#303030] text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="px-4 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <span>+</span>
            <span>Add Review</span>
          </button>
        </div>
      </div>

      {/* Status Toast */}
      {statusBanner && (
        <div
          className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between ${
            statusBanner.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-700"
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="ml-3 text-[11px] font-bold underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-[#e3e3e3] p-4">
          <div className="text-[11px] font-semibold text-[#616161] uppercase tracking-wider">
            Total Published Reviews
          </div>
          <div className="text-2xl font-bold text-[#1a1a1a] mt-1">{stats.total}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#e3e3e3] p-4">
          <div className="text-[11px] font-semibold text-[#616161] uppercase tracking-wider">
            Average Star Rating
          </div>
          <div className="text-2xl font-bold text-[#1a1a1a] mt-1 flex items-center gap-1.5">
            <span>{stats.avg}</span>
            <span className="text-amber-500 text-base">★</span>
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#e3e3e3] p-4">
          <div className="text-[11px] font-semibold text-[#616161] uppercase tracking-wider">
            Reviews With Photos / Videos
          </div>
          <div className="text-2xl font-bold text-[#1a1a1a] mt-1">{stats.withMedia}</div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-[#e3e3e3] p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search reviewer name, comment, location..."
          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#d4d4d4] bg-[#fafafa] focus:bg-white focus:outline-none focus:border-black text-[#1a1a1a]"
        />
        <select
          value={productFilter}
          onChange={(e) => setProductFilter(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg border border-[#d4d4d4] bg-white text-[#1a1a1a] font-medium cursor-pointer"
        >
          <option value="all">All Products ({reviews.length})</option>
          {productOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.title}
            </option>
          ))}
        </select>
        <select
          value={mediaFilter}
          onChange={(e) =>
            setMediaFilter(e.target.value as "all" | "with-media" | "text-only")
          }
          className="px-3 py-1.5 text-xs rounded-lg border border-[#d4d4d4] bg-white text-[#1a1a1a] font-medium cursor-pointer"
        >
          <option value="all">All Formats</option>
          <option value="with-media">With Photos / Videos</option>
          <option value="text-only">Text Only</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as "all" | "customer")}
          className="px-3 py-1.5 text-xs rounded-lg border border-[#d4d4d4] bg-white text-[#1a1a1a] font-medium cursor-pointer"
        >
          <option value="all">All Sources</option>
          <option value="customer">Customer Uploaded Only</option>
        </select>
      </div>

      {/* Reviews List */}
      <div className="bg-white rounded-xl border border-[#e3e3e3] overflow-hidden shadow-2xs">
        {loading ? (
          <div className="p-10 text-center text-xs text-[#616161]">Loading reviews...</div>
        ) : filteredReviews.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-[#303030]">No matching reviews</p>
            <p className="text-xs text-[#616161]">
              Try clearing your filter or click &quot;+ Add Review&quot; to publish a new one.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#efefef]">
            {filteredReviews.map((rev) => {
              const pid = rev.productId || "store";
              const prodLabel = productNameMap[pid] || rev.productName || pid;
              return (
                <div
                  key={rev.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4 hover:bg-[#fafafa] transition-colors"
                >
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#1a1a1a] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {rev.author.charAt(0).toUpperCase()}
                      </div>
                      <span className="text-sm font-bold text-[#1a1a1a]">{rev.author}</span>
                      {rev.verified && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          ✓ Verified
                        </span>
                      )}
                      <span className="text-amber-500 text-xs">
                        {"★".repeat(rev.rating)}
                        <span className="text-neutral-300">{"★".repeat(5 - rev.rating)}</span>
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[#f1f1f1] border border-[#e3e3e3] text-[#404040] font-medium">
                        {prodLabel}
                      </span>
                      {isCustomerUploaded(rev) && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                          Customer Upload
                        </span>
                      )}
                      {rev.customerEmail && (
                        <span className="text-[11px] text-[#616161] font-mono">
                          {rev.customerEmail}
                        </span>
                      )}
                      <span className="text-[11px] text-[#737373]">{rev.date}</span>
                    </div>

                    {rev.title && (
                      <h4 className="text-xs font-bold text-[#1a1a1a]">{rev.title}</h4>
                    )}
                    <p className="text-xs text-[#404040] leading-relaxed">{rev.comment}</p>

                    {rev.media && rev.media.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {rev.media.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                type: m.type === "video" ? "video" : "image",
                                url: m.url,
                                author: rev.author,
                              })
                            }
                            className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#d4d4d4] bg-neutral-100 hover:border-black transition-colors cursor-pointer"
                          >
                            {m.type === "video" ? (
                              <div className="w-full h-full bg-neutral-900 flex items-center justify-center relative">
                                <video
                                  src={m.url.startsWith("data:") ? m.url : `${m.url}#t=0.1`}
                                  preload="metadata"
                                  className="w-full h-full object-cover opacity-80"
                                  muted
                                  playsInline
                                />
                                <span className="absolute inset-0 flex items-center justify-center text-white text-xs font-bold bg-black/30">
                                  ▶
                                </span>
                              </div>
                            ) : (
                              <img
                                src={m.url}
                                alt={m.name || rev.author}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(rev)}
                      className="px-3 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f5f5f5] text-xs font-semibold text-[#1a1a1a] transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev)}
                      disabled={deletingId === rev.id}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {deletingId === rev.id ? "Deleting..." : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#e3e3e3] w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-[#efefef] px-5 py-4 flex items-center justify-between z-10">
              <div>
                <h2 className="text-base font-bold text-[#1a1a1a]">
                  {editingReview ? "Edit Review" : "Add Manual Review"}
                </h2>
                <p className="text-[11px] text-[#616161]">
                  Changes sync immediately to the live product page, home page, and store.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#f5f5f5] hover:bg-[#e5e5e5] text-xs font-bold text-[#303030] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveReview} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                    Product / Placement
                  </label>
                  <select
                    value={formProductId}
                    onChange={(e) => setFormProductId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] bg-white text-[#1a1a1a]"
                  >
                    {productOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                    Star Rating
                  </label>
                  <div className="flex items-center gap-1.5 pt-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFormRating(star)}
                        className={`text-xl leading-none cursor-pointer transition-transform hover:scale-110 ${
                          star <= formRating ? "text-amber-500" : "text-neutral-300"
                        }`}
                      >
                        ★
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-semibold text-[#404040]">
                      {formRating} / 5
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    placeholder="e.g. Rohan Sharma"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] text-[#1a1a1a]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                    Location (Optional)
                  </label>
                  <input
                    type="text"
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. Mumbai, Maharashtra, India"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] text-[#1a1a1a]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                    Display Date
                  </label>
                  <input
                    type="text"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    placeholder="e.g. December 4, 2026"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] text-[#1a1a1a]"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-[#1a1a1a] pb-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formVerified}
                    onChange={(e) => setFormVerified(e.target.checked)}
                    className="w-4 h-4 rounded border-[#d4d4d4]"
                  />
                  <span>Show &quot;✓ Verified&quot; Buyer Badge</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                  Review Headline (Optional)
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Optional short headline"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] text-[#1a1a1a]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#404040] mb-1">
                  Review Text *
                </label>
                <textarea
                  required
                  rows={4}
                  value={formComment}
                  onChange={(e) => setFormComment(e.target.value)}
                  placeholder="Write the customer review feedback..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#d4d4d4] text-[#1a1a1a]"
                />
              </div>

              {/* Photos & Videos Uploader */}
              <div className="p-3.5 rounded-xl bg-[#fafafa] border border-[#e3e3e3] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-[#1a1a1a]">
                      Customer Photos &amp; Videos ({formMedia.length})
                    </h4>
                    <p className="text-[11px] text-[#616161]">
                      Upload images (PNG/JPG/WebP) or videos (MP4/MOV/WebM up to 100MB), or paste a link.
                    </p>
                  </div>
                  <label
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold shrink-0 transition-colors ${
                      isUploadingMedia
                        ? "bg-neutral-500 cursor-wait"
                        : "bg-[#1a1a1a] hover:bg-[#303030] cursor-pointer"
                    }`}
                  >
                    <span>
                      {isUploadingMedia
                        ? uploadProgress !== null
                          ? `Uploading ${uploadProgress}%...`
                          : "Uploading..."
                        : "Upload Photos / Videos"}
                    </span>
                    <input
                      type="file"
                      accept="image/*,video/*,.mp4,.mov,.webm,.mkv,.m4v,.avi"
                      multiple
                      disabled={isUploadingMedia}
                      onChange={handleUploadMediaFiles}
                      className="hidden"
                    />
                  </label>
                </div>

                {isUploadingMedia && uploadProgress !== null && (
                  <div className="w-full bg-neutral-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-black h-full transition-all duration-200"
                      style={{ width: `${Math.max(6, uploadProgress)}%` }}
                    />
                  </div>
                )}

                {modalFeedback && (
                  <div
                    className={`px-3 py-2 rounded-lg text-xs font-medium border ${
                      modalFeedback.type === "error"
                        ? "bg-red-50 border-red-200 text-red-700"
                        : modalFeedback.type === "success"
                          ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                          : "bg-blue-50 border-blue-200 text-blue-800"
                    }`}
                  >
                    {modalFeedback.text}
                  </div>
                )}

                {/* Paste URL row */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={mediaUrlInput}
                    onChange={(e) => setMediaUrlInput(e.target.value)}
                    placeholder="Or paste image / video URL (https://...)"
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#d4d4d4] bg-white text-[#1a1a1a]"
                  />
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddMediaUrl("image")}
                      className="px-2.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f1f1f1] text-[11px] font-semibold text-[#1a1a1a] cursor-pointer"
                    >
                      + Image URL
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddMediaUrl("video")}
                      className="px-2.5 py-1.5 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f1f1f1] text-[11px] font-semibold text-[#1a1a1a] cursor-pointer"
                    >
                      + Video URL
                    </button>
                  </div>
                </div>

                {/* Media preview grid */}
                {formMedia.length > 0 && (
                  <div className="flex flex-wrap gap-3 pt-1">
                    {formMedia.map((m) => (
                      <div
                        key={m.id}
                        className="relative w-24 h-24 rounded-lg overflow-hidden border border-[#d4d4d4] bg-neutral-100 group"
                      >
                        {m.type === "video" ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                type: "video",
                                url: m.url,
                                author: formAuthor || "Review Preview",
                              })
                            }
                            title={`Click to play ${m.name || "video"}`}
                            className="w-full h-full relative bg-neutral-900 block cursor-pointer"
                          >
                            <video
                              src={m.url.startsWith("data:") ? m.url : `${m.url}#t=0.1`}
                              preload="metadata"
                              className="w-full h-full object-cover opacity-85"
                              muted
                              playsInline
                            />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40 transition-colors">
                              <span className="w-7 h-7 rounded-full bg-white/95 text-black text-xs font-bold flex items-center justify-center shadow">
                                ▶
                              </span>
                            </span>
                            <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold uppercase tracking-wide">
                              Video
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewMedia({
                                type: "image",
                                url: m.url,
                                author: formAuthor || "Review Preview",
                              })
                            }
                            className="w-full h-full block cursor-pointer"
                          >
                            <img
                              src={m.url}
                              alt={m.name || "Review media"}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(evt) => {
                            evt.stopPropagation();
                            handleRemoveMedia(m.id);
                          }}
                          title="Remove attachment"
                          className="absolute top-1 right-1 z-20 w-5 h-5 rounded-full bg-black/85 text-white text-[10px] font-bold flex items-center justify-center hover:bg-red-600 cursor-pointer shadow"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#efefef]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f5f5f5] text-xs font-semibold text-[#303030] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isUploadingMedia}
                  className="px-5 py-2 rounded-lg bg-[#1a1a1a] hover:bg-[#303030] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isSaving
                    ? "Saving..."
                    : editingReview
                      ? "Save Changes"
                      : "Publish Review"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox preview */}
      {previewMedia && (
        <div
          onClick={() => setPreviewMedia(null)}
          className="fixed inset-0 z-[99999] bg-black/85 flex items-center justify-center p-4 cursor-pointer"
        >
          <button
            type="button"
            onClick={() => setPreviewMedia(null)}
            className="fixed top-5 right-5 px-4 py-2 rounded-full bg-white text-black text-xs font-bold shadow-lg cursor-pointer"
          >
            ✕ Close
          </button>
          {previewMedia.type === "video" ? (
            <video
              src={previewMedia.url}
              controls
              autoPlay
              playsInline
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] rounded-xl bg-black cursor-default"
            />
          ) : (
            <img
              src={previewMedia.url}
              alt={`Review media by ${previewMedia.author}`}
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] object-contain rounded-xl cursor-default"
            />
          )}
        </div>
      )}
    </div>
  );
};
