"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { DetailedProduct } from "@/lib/data/product-catalog";
import { StoreOrder } from "@/lib/data/orders-store";
import { saveMediaToDB, getMediaFromDB } from "@/lib/utils/media-db";

interface ProductEditorModalProps {
  product: DetailedProduct;
  orders: StoreOrder[];
  isOpen: boolean;
  onClose: () => void;
  onSave?: (updatedProduct: DetailedProduct) => void;
}

export const ProductEditorModal: React.FC<ProductEditorModalProps> = ({
  product,
  orders,
  isOpen,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(product.title);
  const [description, setDescription] = useState(product.introduction || product.tagline || "");
  const [category, setCategory] = useState("Computer Monitor Accessories in Video Accessories");
  const [vendor, setVendor] = useState("LightInMotion");
  const [productType, setProductType] = useState<any>(product.category || "Monitor Backlight");
  const [tags, setTags] = useState("RGB lighting, ambient sync, gaming, desk lighting");
  const [images, setImages] = useState<string[]>(() =>
    Array.from(new Set(product.images || []))
  );
  const [video, setVideo] = useState<string | undefined>(product.video);
  const [videoUrlInput, setVideoUrlInput] = useState("");

  useEffect(() => {
    getMediaFromDB(product.id).then((saved) => {
      if (saved) {
        if (saved.images && saved.images.length > 0) setImages(Array.from(new Set(saved.images)));
        if (saved.video !== undefined) setVideo(saved.video);
      }
    });
    try {
      const stored = localStorage.getItem("lim_catalog_overrides_v1");
      if (stored) {
        const overrides = JSON.parse(stored);
        const ov = overrides[product.id] || overrides[product.slug];
        if (ov) {
          if (ov.images && ov.images.length > 0) setImages(Array.from(new Set(ov.images)));
          if (ov.video !== undefined) setVideo(ov.video);
        }
      }
    } catch {}
  }, [product.id, product.slug]);

  const isVideoUrl = (url?: string) => {
    if (!url) return false;
    return (
      url.startsWith("data:video/") ||
      url.endsWith(".mp4") ||
      url.endsWith(".webm") ||
      url.endsWith(".mov") ||
      url.includes("/videos/")
    );
  };

  // Upload image or video files directly from device
  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const isImg = file.type.startsWith("image/");
      const isVid = file.type.startsWith("video/");

      if (!isImg && !isVid) {
        alert("Please select valid image or video files.");
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const res = event.target.result as string;
          if (isVid) {
            setVideo(res);
          } else {
            setImages((prev) => [...prev, res]);
          }
        }
      };
      reader.readAsDataURL(file);
    });

    e.target.value = "";
  };

  // Delete image
  const handleDeleteImage = (indexToDelete: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== indexToDelete));
  };

  // Delete video
  const handleDeleteVideo = () => {
    setVideo(undefined);
  };

  // Set as primary image
  const handleSetPrimary = (indexToPrimary: number) => {
    setImages((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(indexToPrimary, 1);
      return [item, ...copy];
    });
  };

  // Dynamic variants state from product catalog
  const [variants, setVariants] = useState(
    product.variants.map((v, i) => ({
      id: v.id,
      name: v.name,
      sku: (v as any).sku || `LIM-${product.id.slice(0, 2).toUpperCase()}-${15 + i * 4}`,
      price: v.priceInINR,
      available: (v as any).available !== undefined ? (v as any).available : 30 + (i * 7) % 45,
    }))
  );

  // Real-time sales stats for this product calculated from actual orders
  const productStats = React.useMemo(() => {
    let unitsSold = 0;
    let netSales = 0;
    const buyerSet = new Set<string>();

    orders.forEach((o) => {
      o.items.forEach((it) => {
        if (it.productId === product.id || it.title.toLowerCase().includes(product.title.toLowerCase())) {
          unitsSold += it.quantity;
          netSales += it.price * it.quantity;
          buyerSet.add(o.customer.email || o.customer.phone);
        }
      });
    });

    return {
      unitsSold,
      buyers: buyerSet.size,
      netSales,
    };
  }, [orders, product.id, product.title]);

  if (!isOpen) return null;

  const [isSaving, setIsSaving] = useState(false);

  const handlePriceChange = (idx: number, newPrice: number) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, price: newPrice } : v))
    );
  };

  const handleStockChange = (idx: number, newStock: number) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, available: newStock } : v))
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const cleanImages = images.filter((img, idx, arr) => arr.indexOf(img) === idx);
      const finalImages = cleanImages;
      const finalVideo = video !== undefined ? video : product.video;

      // Save full media to IndexedDB (supports multi-megabyte videos without size limits)
      try {
        await saveMediaToDB(product.id, {
          images: finalImages,
          video: finalVideo,
        });
        if (product.slug && product.slug !== product.id) {
          await saveMediaToDB(product.slug, {
            images: finalImages,
            video: finalVideo,
          });
        }
      } catch (err) {
        console.warn("IndexedDB direct save error:", err);
      }

      if (onSave) {
        await onSave({
          ...product,
          title,
          introduction: description,
          images: finalImages,
          video: finalVideo,
          variants: variants.map((v) => ({
            id: v.id,
            name: v.name,
            priceInINR: v.price,
          })),
        });
      }
    } finally {
      setIsSaving(false);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 p-4">
      <div className="bg-[#f6f6f7] w-full max-w-6xl max-h-[92vh] rounded-2xl border border-neutral-300 shadow-2xl flex flex-col overflow-hidden text-black font-sans">
        
        {/* Top Header matching Screenshot 6 */}
        <div className="bg-white px-6 py-4 border-b border-neutral-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="text-neutral-500 hover:text-black font-bold text-sm cursor-pointer"
            >
              ← Products
            </button>
            <span className="text-neutral-300">/</span>
            <span className="font-extrabold text-sm text-black truncate max-w-md">
              {title}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-bold text-neutral-600 hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="bg-black hover:bg-neutral-800 disabled:opacity-60 text-white px-5 py-2 rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-colors"
            >
              {isSaving ? "Publishing to Store..." : "Save Changes"}
            </button>
          </div>
        </div>

        {/* Main Content Two-Column Canvas matching Screenshot 6 & 4 */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            
            {/* Left Column (8 cols): Title, Description, Media, Variants Matrix, SEO */}
            <div className="lg:col-span-8 space-y-6">
              
              {/* Title & Description Card */}
              <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-4">
                <div>
                  <label className="block text-xs font-bold text-neutral-700 uppercase mb-1.5">
                    Title
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-xl px-4 py-2.5 text-sm font-semibold text-black outline-none focus:border-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-neutral-700 uppercase mb-1.5">
                    Description
                  </label>
                  {/* Rich Text Toolbar Silhouette */}
                  <div className="border border-neutral-300 rounded-xl overflow-hidden bg-white">
                    <div className="flex items-center gap-2 p-2 bg-neutral-100 border-b border-neutral-200 text-xs text-neutral-600">
                      <span className="font-bold px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">B</span>
                      <span className="italic px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">I</span>
                      <span className="underline px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">U</span>
                      <span className="text-neutral-300">|</span>
                      <span className="px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">• List</span>
                      <span className="px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">1. Num</span>
                      <span className="text-neutral-300">|</span>
                      <span className="px-1.5 py-0.5 rounded hover:bg-neutral-200 cursor-pointer">🔗 Link</span>
                    </div>
                    <textarea
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full p-4 text-xs leading-relaxed text-black outline-none resize-none"
                    />
                  </div>
                </div>
              </div>

              {/* Media Gallery Card with Delete & Device Upload (Photos & Videos) */}
              <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-neutral-700 uppercase">Media ({images.length + (video ? 1 : 0)})</h3>
                    <p className="text-[11px] text-neutral-400 mt-0.5">Upload photos and videos from device or delete old ones</p>
                  </div>
                  <label
                    htmlFor="product-media-file-input"
                    className="text-xs text-[#005bd3] hover:underline font-semibold cursor-pointer"
                  >
                    + Upload Photo / Video
                  </label>
                </div>

                {/* Hidden File Input for Device Photo & Video Upload */}
                <input
                  type="file"
                  id="product-media-file-input"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleMediaUpload}
                  className="hidden"
                />

                <div className="flex items-center gap-3 overflow-x-auto pb-2">
                  {/* Dedicated Product Video Card if Video Exists */}
                  {video && (
                    <div className="relative w-28 h-28 rounded-xl overflow-hidden border-2 border-blue-500/40 bg-neutral-900 shrink-0 group shadow-xs">
                      <video
                        src={video}
                        className="w-full h-full object-cover"
                        muted
                        autoPlay
                        loop
                        playsInline
                      />

                      {/* Delete Video Button */}
                      <button
                        type="button"
                        onClick={handleDeleteVideo}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center text-xs font-bold shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                        title="Delete this video"
                        aria-label="Delete video"
                      >
                        ✕
                      </button>

                      <span className="absolute bottom-1.5 left-1.5 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs flex items-center gap-1">
                        ▶ Video
                      </span>
                    </div>
                  )}

                  {/* Product Photos / Media List */}
                  {images.map((img, i) => (
                    <div
                      key={i}
                      className="relative w-28 h-28 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-100 shrink-0 group shadow-xs"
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
                        <Image src={img} alt={`Product media ${i + 1}`} fill className="object-cover" />
                      )}

                      {/* Delete Old Image Button */}
                      <button
                        type="button"
                        onClick={() => handleDeleteImage(i)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center text-xs font-bold shadow-md cursor-pointer transition-transform hover:scale-110 z-10"
                        title="Delete this item"
                        aria-label="Delete media item"
                      >
                        ✕
                      </button>

                      {/* Primary Badge or Make Primary Action */}
                      {i === 0 && !video ? (
                        <span className="absolute bottom-1.5 left-1.5 bg-black/85 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shadow-xs">
                          Primary
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetPrimary(i)}
                          className="absolute bottom-1.5 left-1.5 bg-black/70 hover:bg-black text-white text-[8px] font-semibold px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-xs"
                        >
                          Make Primary
                        </button>
                      )}
                    </div>
                  ))}

                  {/* Add Media Upload Trigger */}
                  <label
                    htmlFor="product-media-file-input"
                    className="w-28 h-28 rounded-xl border-2 border-dashed border-neutral-300 hover:border-black flex flex-col items-center justify-center text-neutral-400 hover:text-black cursor-pointer transition-colors shrink-0 bg-neutral-50/70 hover:bg-neutral-100"
                  >
                    <span className="text-xl font-bold">+</span>
                    <span className="text-[10px] font-bold mt-1">Upload</span>
                    <span className="text-[8px] text-neutral-400 mt-0.5">Photo or Video</span>
                  </label>
                </div>

                {/* Direct Video URL / Embed Attachment */}
                <div className="pt-3 border-t border-neutral-100 flex items-center gap-2">
                  <input
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => setVideoUrlInput(e.target.value)}
                    placeholder="Or paste video link (MP4 URL, YouTube, Instagram Reel, or Drive link)"
                    className="flex-1 bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-1.5 text-xs text-black placeholder-neutral-400 outline-none focus:border-black"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (videoUrlInput.trim()) {
                        setVideo(videoUrlInput.trim());
                        setVideoUrlInput("");
                      }
                    }}
                    className="bg-black hover:bg-neutral-800 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer shrink-0"
                  >
                    Set Video URL
                  </button>
                </div>
              </div>

              {/* Variants Matrix Table matching Screenshot 4 */}
              <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xs overflow-hidden space-y-0">
                <div className="p-4 px-6 border-b border-neutral-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-bold text-neutral-700 uppercase">Variants Options</h3>
                    <p className="text-xs text-neutral-500 mt-0.5">Manage pricing, SKU codes, and inventory levels</p>
                  </div>
                  <span className="text-xs font-mono font-bold text-neutral-600 bg-neutral-100 px-2.5 py-1 rounded-md">
                    {variants.length} active variants
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 font-semibold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="py-3 px-4">Variant / Size</th>
                        <th className="py-3 px-4">Price (INR ₹)</th>
                        <th className="py-3 px-4">Available</th>
                        <th className="py-3 px-4 text-center">Publishing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100">
                      {variants.map((v, i) => (
                        <tr key={v.id} className="hover:bg-neutral-50 transition-colors">
                          <td className="py-3 px-4">
                            <span className="font-bold text-black block">{v.name}</span>
                            <span className="text-[10px] font-mono text-neutral-400">{v.sku}</span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1 bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1 w-32 focus-within:border-black">
                              <span className="text-neutral-500 font-bold">₹</span>
                              <input
                                type="number"
                                value={v.price}
                                onChange={(e) => handlePriceChange(i, Number(e.target.value))}
                                className="w-full bg-transparent font-bold text-black text-xs outline-none"
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              value={v.available}
                              onChange={(e) => handleStockChange(i, Number(e.target.value))}
                              className="w-20 bg-neutral-50 border border-neutral-300 rounded-lg px-2.5 py-1 font-mono font-semibold text-black text-xs outline-none focus:border-black"
                            />
                          </td>
                          <td className="py-3 px-4 text-center">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                              <span>✓</span>
                              <span>Online Store</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Search Engine Listing Preview matching Screenshot 4 */}
              <div className="bg-white rounded-2xl border border-neutral-200 p-6 shadow-2xs space-y-2">
                <span className="text-xs font-bold text-neutral-700 uppercase block">
                  Search engine listing
                </span>
                <div className="pt-2 text-xs font-sans">
                  <span className="text-xs text-neutral-500 block">LIGHTINMOTION</span>
                  <span className="text-xs text-emerald-700 font-mono block">
                    https://lightinmotionofficial.com/products/{product.slug}
                  </span>
                  <h4 className="text-sm font-bold text-[#1a0dab] hover:underline cursor-pointer mt-0.5">
                    {title}
                  </h4>
                  <p className="text-xs text-neutral-600 line-clamp-2 mt-1 leading-relaxed">
                    {description}
                  </p>
                </div>
              </div>

            </div>

            {/* Right Column (4 cols): Sales Past 90 Days & Product Organization matching Screenshot 6 */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Sales Past 90 Days Card */}
              <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-2xs space-y-3">
                <h3 className="text-xs font-bold text-neutral-700 uppercase">Sales past 90 days</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-neutral-100">
                    <span className="text-neutral-500">Units sold</span>
                    <span className="font-bold text-black">{productStats.unitsSold} units</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-neutral-100">
                    <span className="text-neutral-500">Buyers</span>
                    <span className="font-bold text-black">{productStats.buyers} customers</span>
                  </div>
                  <div className="flex justify-between py-1 pt-2">
                    <span className="text-neutral-500">Net sales</span>
                    <span className="font-black text-black">₹{productStats.netSales.toLocaleString("en-IN")}</span>
                  </div>
                </div>
              </div>

              {/* Product Organization Card */}
              <div className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-2xs space-y-4 text-xs">
                <h3 className="text-xs font-bold text-neutral-700 uppercase">Product organization</h3>
                
                <div>
                  <label className="block text-neutral-500 mb-1 font-semibold">Type</label>
                  <input
                    type="text"
                    value={productType}
                    onChange={(e) => setProductType(e.target.value as any)}
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-2 text-black font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1 font-semibold">Vendor</label>
                  <input
                    type="text"
                    value={vendor}
                    onChange={(e) => setVendor(e.target.value)}
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-2 text-black font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1 font-semibold">Tags</label>
                  <input
                    type="text"
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    className="w-full bg-neutral-50 border border-neutral-300 rounded-lg px-3 py-2 text-black font-medium outline-none"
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
