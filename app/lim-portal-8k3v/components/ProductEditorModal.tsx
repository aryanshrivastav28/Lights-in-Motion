"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { DetailedProduct } from "@/lib/data/product-catalog";
import { StoreOrder } from "@/lib/data/orders-store";
import { saveMediaToDB, getMediaFromDB } from "@/lib/utils/media-db";
import { isImageFile, isVideoFile, uploadProductMediaFile } from "@/lib/utils/catalog-sync";

interface ProductEditorModalProps {
  product: DetailedProduct;
  isNew?: boolean;
  orders: StoreOrder[];
  isOpen: boolean;
  onClose: () => void;
  onSave?: (updatedProduct: DetailedProduct) => Promise<void> | void;
  onDeleteProduct?: (productId: string) => Promise<void> | void;
}

export const ProductEditorModal: React.FC<ProductEditorModalProps> = ({
  product,
  isNew = false,
  isOpen,
  onClose,
  onSave,
  onDeleteProduct,
}) => {
  const [title, setTitle] = useState(product.title);
  const [headline, setHeadline] = useState(product.headline || "");
  const [tagline, setTagline] = useState(product.tagline || "");
  const [description, setDescription] = useState(product.introduction || product.shortDescription || "");
  const [category, setCategory] = useState<DetailedProduct["category"]>(
    product.category || "LIGHTINMOTION Collection"
  );
  const [badge, setBadge] = useState<DetailedProduct["badge"]>(product.badge || "BEST SELLING");
  const [basePriceInINR, setBasePriceInINR] = useState<number>(product.basePriceInINR || 1599);
  const [compareAtPriceInINR, setCompareAtPriceInINR] = useState<number>(
    product.compareAtPriceInINR || 1999
  );
  const [vendor, setVendor] = useState("LightInMotion");
  const [tags, setTags] = useState("RGB lighting, ambient sync, gaming, desk lighting");
  const [images, setImages] = useState<string[]>(() =>
    Array.from(new Set(product.images || []))
  );
  const [video, setVideo] = useState<string | undefined>(product.video);
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [variants, setVariants] = useState(
    (product.variants || []).map((v, i) => ({
      id: v.id,
      name: v.name,
      sku: v.sku || `LIM-${product.id.slice(0, 2).toUpperCase()}-${15 + i * 4}`,
      price: v.priceInINR,
      compareAtPrice: v.compareAtPriceInINR || product.compareAtPriceInINR || v.priceInINR + 500,
      available: v.available !== undefined ? v.available : 30 + ((i * 7) % 45),
    }))
  );

  useEffect(() => {
    if (isNew) return;
    getMediaFromDB(product.id).then((saved) => {
      if (saved) {
        if (saved.images !== undefined) setImages(Array.from(new Set(saved.images)));
        if (saved.video !== undefined) setVideo(saved.video);
      }
    });
    try {
      const stored = localStorage.getItem("lim_catalog_overrides_v1");
      if (stored) {
        const overrides = JSON.parse(stored);
        const ov = overrides[product.id] || overrides[product.slug];
        if (ov) {
          if (ov.images !== undefined) setImages(Array.from(new Set(ov.images)));
          if (ov.video !== undefined) setVideo(ov.video);
        }
      }
    } catch {}
  }, [product.id, product.slug, isNew]);

  const isVideoUrl = (url?: string) => {
    if (!url) return false;
    return (
      url.startsWith("data:video/") ||
      url.endsWith(".mp4") ||
      url.endsWith(".webm") ||
      url.endsWith(".mov") ||
      url.includes("/videos/") ||
      url.includes("/video/upload/")
    );
  };

  // Upload image or video files directly from device (cloud CDN or compressed)
  const handleMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingMedia(true);
    setUploadProgress(0);
    setUploadNotice(null);

    for (const file of Array.from(files)) {
      const isImg = isImageFile(file);
      const isVid = isVideoFile(file);

      if (!isImg && !isVid) {
        alert("Please select valid image or video files.");
        continue;
      }

      try {
        const result = await uploadProductMediaFile(file, {
          onProgress: (pct) => setUploadProgress(pct),
        });
        if (result.isVideo) {
          setVideo(result.url);
          setImages((prev) =>
            prev.filter((img) => !img.startsWith("/products/") && !img.startsWith("/images/"))
          );
          if (result.needsCdnForMobile) {
            setUploadNotice(
              "Cloud video upload could not complete (offline/DB unavailable), so the video stayed local in this browser. Check your connection/database or connect Vercel Blob / Cloudinary in Vercel Environment Variables."
            );
          } else if (result.uploadedToCloudCdn) {
            setUploadNotice("Video uploaded to Cloud Storage — ready for all devices & mobile!");
          }
        } else {
          setImages((prev) => {
            const withoutDefaults = prev.filter(
              (img) => !img.startsWith("/products/") && !img.startsWith("/images/")
            );
            return Array.from(new Set([...withoutDefaults, result.url]));
          });
          if (result.uploadedToCloudCdn) {
            setUploadNotice("Photo uploaded to Cloud CDN!");
          }
        }
      } catch (err) {
        console.error("Upload error:", err);
        alert("Failed to process media file.");
      }
    }

    setIsUploadingMedia(false);
    e.target.value = "";
  };

  const handleDeleteImage = (indexToDelete: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== indexToDelete));
  };

  const handleDeleteVideo = () => {
    setVideo("");
  };

  const handleSetPrimary = (indexToPrimary: number) => {
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(indexToPrimary, 1);
      return [item, ...copy];
    });
  };

  const handleVariantChange = (
    idx: number,
    field: "name" | "sku" | "price" | "compareAtPrice" | "available",
    value: string | number
  ) => {
    setVariants((prev) => {
      const next = prev.map((v, i) => (i === idx ? { ...v, [field]: value } : v));
      if (idx === 0 && field === "price") {
        setBasePriceInINR(Number(value) || 0);
      }
      if (idx === 0 && field === "compareAtPrice") {
        setCompareAtPriceInINR(Number(value) || 0);
      }
      return next;
    });
  };

  const handleAddVariant = () => {
    const num = variants.length + 1;
    setVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now()}-${num}`,
        name: `Edition ${num}`,
        sku: `LIM-${(title || "PR").slice(0, 2).toUpperCase()}-0${num}`,
        price: basePriceInINR || 1999,
        compareAtPrice: compareAtPriceInINR || (basePriceInINR || 1999) + 500,
        available: 25,
      },
    ]);
  };

  const handleRemoveVariant = (idx: number) => {
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!title.trim()) {
      alert("Product title is required.");
      return;
    }

    setIsSaving(true);
    try {
      const cleanImages = images.filter((img, idx, arr) => arr.indexOf(img) === idx);
      const finalImages = cleanImages;
      const finalVideo = video !== undefined ? video : "";

      const generatedSlug =
        isNew
          ? title
              .toLowerCase()
              .trim()
              .replace(/[^\w\s-]/g, "")
              .replace(/[\s_-]+/g, "-")
              .replace(/^-+|-+$/g, "") || `product-${Date.now()}`
          : product.slug;
      const targetId = isNew ? generatedSlug : product.id;

      try {
        await saveMediaToDB(targetId, {
          images: finalImages,
          video: finalVideo || undefined,
        });
        if (generatedSlug && generatedSlug !== targetId) {
          await saveMediaToDB(generatedSlug, {
            images: finalImages,
            video: finalVideo || undefined,
          });
        }
      } catch (err) {
        console.warn("IndexedDB direct save error:", err);
      }

      const mappedVariants = variants.map((v) => ({
        id: v.id,
        name: v.name,
        sku: v.sku,
        priceInINR: Number(v.price) || 0,
        compareAtPriceInINR: Number(v.compareAtPrice) || undefined,
        available: Number(v.available) || 0,
      }));

      const effectiveBasePrice =
        Number(basePriceInINR) > 0
          ? Number(basePriceInINR)
          : mappedVariants.length > 0
            ? Math.min(...mappedVariants.map((v) => v.priceInINR))
            : 1599;

      if (onSave) {
        await onSave({
          ...product,
          id: targetId,
          slug: generatedSlug,
          title: title.trim(),
          headline: headline.trim() || title.trim(),
          tagline: tagline.trim() || product.tagline,
          introduction: description.trim(),
          shortDescription: description.trim().slice(0, 180) || product.shortDescription,
          category,
          badge,
          basePriceInINR: effectiveBasePrice,
          compareAtPriceInINR: Number(compareAtPriceInINR) || effectiveBasePrice + 400,
          images: finalImages,
          video: finalVideo || undefined,
          variants: mappedVariants,
        });
      }
    } finally {
      setIsSaving(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-4">
      <div className="bg-[#f1f1f1] w-full max-w-6xl max-h-[92vh] rounded-2xl border border-[#e3e3e3] shadow-2xl flex flex-col overflow-hidden text-[#303030] font-sans">
        {/* Top Header */}
        <div className="bg-white px-6 py-3.5 border-b border-[#ebebeb] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="text-[#616161] hover:text-black font-semibold text-xs cursor-pointer"
            >
              ← Products
            </button>
            <span className="text-[#d4d4d4]">/</span>
            <span className="font-semibold text-sm text-[#303030] truncate max-w-md">
              {isNew ? "Add New Product" : title}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {!isNew && onDeleteProduct && (
              <button
                type="button"
                onClick={async () => {
                  if (confirm(`Permanently delete "${title}" from the store?`)) {
                    await onDeleteProduct(product.id);
                    onClose();
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer"
              >
                Delete Product
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[#616161] hover:bg-[#f1f1f1] transition-colors cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={isSaving || isUploadingMedia}
              onClick={handleSave}
              className="bg-[#303030] hover:bg-[#1a1a1a] disabled:opacity-60 text-white px-4 py-1.5 rounded-lg text-xs font-semibold shadow-xs cursor-pointer transition-colors"
            >
              {isSaving ? "Publishing to Store..." : "Save"}
            </button>
          </div>
        </div>

        {/* Main Content Canvas */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column (8 cols) */}
            <div className="lg:col-span-8 space-y-5">
              {/* Title & Description Card */}
              <div className="bg-white rounded-xl border border-[#e3e3e3] p-5 shadow-2xs space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. LightinMotion Monitor Backlight"
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-sm text-[#303030] outline-none focus:border-[#303030]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Headline
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Go Beyond Your Screen."
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-xs text-[#303030] outline-none focus:border-[#303030]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Description
                  </label>
                  <div className="border border-[#d4d4d4] rounded-lg overflow-hidden bg-white">
                    <div className="flex items-center gap-2 p-2 bg-[#f7f7f7] border-b border-[#e3e3e3] text-xs text-[#616161]">
                      <span className="font-bold px-1.5 py-0.5 rounded">B</span>
                      <span className="italic px-1.5 py-0.5 rounded">I</span>
                      <span className="underline px-1.5 py-0.5 rounded">U</span>
                      <span className="text-[#d4d4d4]">|</span>
                      <span className="px-1.5 py-0.5 rounded">Paragraph</span>
                    </div>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full p-3 text-xs leading-relaxed text-[#303030] outline-none resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Media Card */}
              <div className="bg-white rounded-xl border border-[#e3e3e3] p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-[#303030]">
                      Media ({images.length + (video ? 1 : 0)})
                    </h3>
                    <p className="text-[11px] text-[#616161] mt-0.5">
                      Uploading new media automatically replaces old placeholder photos across all store pages.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {images.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setImages([])}
                        className="text-xs text-rose-600 hover:text-rose-700 font-semibold cursor-pointer hover:underline"
                      >
                        Remove All Photos
                      </button>
                    )}
                    <label
                      htmlFor="product-media-file-input"
                      className="text-xs text-[#005bd3] hover:underline font-semibold cursor-pointer"
                    >
                      {isUploadingMedia
                        ? uploadProgress > 0
                          ? `Uploading... ${uploadProgress}%`
                          : "Uploading..."
                        : "+ Add photo / video"}
                    </label>
                  </div>
                </div>

                {uploadNotice && (
                  <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                    {uploadNotice}
                  </div>
                )}

                <input
                  type="file"
                  id="product-media-file-input"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleMediaUpload}
                  className="hidden"
                />

                <div className="flex items-center gap-3 overflow-x-auto pb-2">
                  {video && (
                    <div className="relative w-28 h-28 rounded-xl overflow-hidden border-2 border-[#005bd3]/40 bg-neutral-900 shrink-0 group shadow-xs">
                      <video
                        src={video}
                        className="w-full h-full object-cover"
                        muted
                        autoPlay
                        loop
                        playsInline
                      />
                      <button
                        type="button"
                        onClick={handleDeleteVideo}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center text-xs font-bold shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                        title="Delete video"
                      >
                        ✕
                      </button>
                      <span className="absolute bottom-1.5 left-1.5 bg-[#005bd3] text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                        ▶ Video
                      </span>
                    </div>
                  )}

                  {images.map((img, i) => (
                    <div
                      key={i}
                      className="relative w-28 h-28 rounded-xl overflow-hidden border border-[#e3e3e3] bg-neutral-100 shrink-0 group shadow-xs"
                    >
                      {isVideoUrl(img) ? (
                        <video
                          src={img}
                          className="w-full h-full object-cover"
                          muted
                          autoPlay
                          loop
                          playsInline
                        />
                      ) : (
                        <Image
                          src={img}
                          alt={`Product media ${i + 1}`}
                          fill
                          unoptimized={img.startsWith("data:") || img.startsWith("http") || img.startsWith("/api/")}
                          className="object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(i)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center text-xs font-bold shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                        title="Delete photo"
                      >
                        ✕
                      </button>
                      {i === 0 && !video ? (
                        <span className="absolute bottom-1.5 left-1.5 bg-black/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                          Primary
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(i)}
                          className="absolute bottom-1.5 left-1.5 bg-black/75 hover:bg-black text-white text-[9px] font-semibold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        >
                          Make Primary
                        </button>
                      )}
                    </div>
                  ))}

                  <label
                    htmlFor="product-media-file-input"
                    className="w-28 h-28 rounded-xl border border-dashed border-[#c9cccf] hover:border-[#303030] flex flex-col items-center justify-center text-[#616161] hover:text-black cursor-pointer transition-colors shrink-0 bg-[#fafafa]"
                  >
                    <span className="text-lg font-bold">+</span>
                    <span className="text-[11px] font-medium mt-0.5">Add file</span>
                  </label>
                </div>

                {/* Direct URL Inputs for instant CDN / external Photo or Video */}
                <div className="pt-3 border-t border-[#ebebeb] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={imageUrlInput}
                      onChange={(e) => setImageUrlInput(e.target.value)}
                      placeholder="Paste direct image URL..."
                      className="flex-1 bg-white border border-[#d4d4d4] rounded-lg px-2.5 py-1.5 text-xs text-[#303030] outline-none focus:border-[#303030]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (imageUrlInput.trim()) {
                          setImages((prev) => {
                            const withoutDefaults = prev.filter(
                              (img) => !img.startsWith("/products/") && !img.startsWith("/images/")
                            );
                            return Array.from(new Set([...withoutDefaults, imageUrlInput.trim()]));
                          });
                          setImageUrlInput("");
                        }
                      }}
                      className="bg-[#f1f1f1] hover:bg-[#e3e3e3] border border-[#d4d4d4] text-[#303030] px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Add Image
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={videoUrlInput}
                      onChange={(e) => setVideoUrlInput(e.target.value)}
                      placeholder="Paste direct MP4 / video URL..."
                      className="flex-1 bg-white border border-[#d4d4d4] rounded-lg px-2.5 py-1.5 text-xs text-[#303030] outline-none focus:border-[#303030]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (videoUrlInput.trim()) {
                          setVideo(videoUrlInput.trim());
                          setVideoUrlInput("");
                        }
                      }}
                      className="bg-[#f1f1f1] hover:bg-[#e3e3e3] border border-[#d4d4d4] text-[#303030] px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Set Video
                    </button>
                  </div>
                </div>
              </div>

              {/* Pricing Card */}
              <div className="bg-white rounded-xl border border-[#e3e3e3] p-5 shadow-2xs space-y-4">
                <h3 className="text-xs font-semibold text-[#303030]">Pricing</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">
                      Base Price (₹ INR)
                    </label>
                    <input
                      type="number"
                      value={basePriceInINR}
                      onChange={(e) => setBasePriceInINR(Number(e.target.value))}
                      className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-xs font-semibold text-[#303030] outline-none focus:border-[#303030]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#616161] mb-1">
                      Compare-at Price (₹ INR)
                    </label>
                    <input
                      type="number"
                      value={compareAtPriceInINR}
                      onChange={(e) => setCompareAtPriceInINR(Number(e.target.value))}
                      className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-xs font-semibold text-[#303030] outline-none focus:border-[#303030]"
                    />
                  </div>
                </div>
              </div>

              {/* Variants Table */}
              <div className="bg-white rounded-xl border border-[#e3e3e3] shadow-2xs overflow-hidden">
                <div className="p-4 px-5 border-b border-[#ebebeb] flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-semibold text-[#303030]">Variants</h3>
                    <p className="text-[11px] text-[#616161] mt-0.5">
                      Manage options, pricing, SKU codes, and stock levels
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="text-xs font-semibold text-[#005bd3] hover:underline cursor-pointer"
                  >
                    + Add variant
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#f7f7f7] border-b border-[#ebebeb] text-[#616161] font-medium text-[11px]">
                      <tr>
                        <th className="py-2.5 px-4">Variant / Size</th>
                        <th className="py-2.5 px-4">Price (₹)</th>
                        <th className="py-2.5 px-4">Compare at (₹)</th>
                        <th className="py-2.5 px-4">Available</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f1f1f1]">
                      {variants.map((v, i) => (
                        <tr key={v.id} className="hover:bg-[#fafafa]">
                          <td className="py-2.5 px-4">
                            <input
                              type="text"
                              value={v.name}
                              onChange={(e) => handleVariantChange(i, "name", e.target.value)}
                              className="font-semibold text-[#303030] bg-transparent border border-transparent hover:border-[#d4d4d4] focus:border-[#303030] rounded px-1.5 py-0.5 outline-none w-36"
                            />
                            <span className="block text-[10px] font-mono text-[#8a8a8a] px-1.5">
                              {v.sku}
                            </span>
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="number"
                              value={v.price}
                              onChange={(e) =>
                                handleVariantChange(i, "price", Number(e.target.value))
                              }
                              className="w-24 bg-white border border-[#d4d4d4] rounded-lg px-2.5 py-1 font-semibold text-[#303030] text-xs outline-none focus:border-[#303030]"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="number"
                              value={v.compareAtPrice}
                              onChange={(e) =>
                                handleVariantChange(i, "compareAtPrice", Number(e.target.value))
                              }
                              className="w-24 bg-white border border-[#d4d4d4] rounded-lg px-2.5 py-1 text-[#616161] text-xs outline-none focus:border-[#303030]"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <input
                              type="number"
                              value={v.available}
                              onChange={(e) =>
                                handleVariantChange(i, "available", Number(e.target.value))
                              }
                              className="w-16 bg-white border border-[#d4d4d4] rounded-lg px-2 py-1 font-mono text-[#303030] text-xs outline-none focus:border-[#303030]"
                            />
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {variants.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveVariant(i)}
                                className="text-rose-600 hover:underline text-[11px] font-medium cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Right Column (4 cols) */}
            <div className="lg:col-span-4 space-y-5">
              <div className="bg-white rounded-xl border border-[#e3e3e3] p-5 shadow-2xs space-y-4 text-xs">
                <h3 className="text-xs font-semibold text-[#303030]">Product organization</h3>

                <div>
                  <label className="block text-[#616161] mb-1 font-medium">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DetailedProduct["category"])}
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-[#303030] font-medium outline-none"
                  >
                    <option value="TV Sync Set">TV Sync Set</option>
                    <option value="Monitor Sync Set">Monitor Sync Set</option>
                    <option value="LIGHTINMOTION Collection">LIGHTINMOTION Collection</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#616161] mb-1 font-medium">Store Badge</label>
                  <select
                    value={badge}
                    onChange={(e) => setBadge(e.target.value as DetailedProduct["badge"])}
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-[#303030] font-medium outline-none"
                  >
                    <option value="BEST SELLING">BEST SELLING</option>
                    <option value="SALE">SALE</option>
                    <option value="NEW ARRIVAL">NEW ARRIVAL</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[#616161] mb-1 font-medium">Tagline</label>
                  <input
                    type="text"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Short product tagline"
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-[#303030] font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[#616161] mb-1 font-medium">Vendor</label>
                  <input
                    type="text"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-[#303030] font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[#616161] mb-1 font-medium">Tags</label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full bg-white border border-[#d4d4d4] rounded-lg px-3 py-2 text-[#303030] font-medium outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default ProductEditorModal;
