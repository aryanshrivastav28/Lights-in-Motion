"use client";

import React, { useState, useEffect } from "react";
import type {
  SetupGuidesPayload,
  SetupMediaItem,
  SetupStepItem,
} from "@/lib/data/setup-guides-store";
import type { DetailedProduct } from "@/lib/data/product-catalog";
import { uploadProductMediaFile } from "@/lib/utils/catalog-sync";

interface SetupGuideManagerProps {
  products: DetailedProduct[];
}

export const SetupGuideManager: React.FC<SetupGuideManagerProps> = ({ products }) => {
  const [data, setData] = useState<SetupGuidesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTarget, setSelectedTarget] = useState<string>("common");

  // Common editor fields
  const [commonWifiSteps, setCommonWifiSteps] = useState<SetupStepItem[]>([]);
  const [commonAppSteps, setCommonAppSteps] = useState<SetupStepItem[]>([]);
  const [commonNote, setCommonNote] = useState("");
  const [commonMedia, setCommonMedia] = useState<SetupMediaItem[]>([]);

  // Product editor fields
  const [prodTitle, setProdTitle] = useState("");
  const [prodSubtitle, setProdSubtitle] = useState("");
  const [prodTip, setProdTip] = useState("");
  const [prodSteps, setProdSteps] = useState<SetupStepItem[]>([]);
  const [prodMedia, setProdMedia] = useState<SetupMediaItem[]>([]);

  // Media controls
  const [mediaUrlInput, setMediaUrlInput] = useState("");
  const [mediaCaptionInput, setMediaCaptionInput] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadTargetIntoForm = (payload: SetupGuidesPayload, target: string) => {
    if (target === "common") {
      setCommonWifiSteps(payload.commonWifiSteps || []);
      setCommonAppSteps(payload.commonAppSteps || []);
      setCommonNote(payload.commonNote || "");
      setCommonMedia(payload.commonMedia || []);
    } else {
      const g = payload.productGuides[target];
      if (g) {
        setProdTitle(g.title || "");
        setProdSubtitle(g.subtitle || "");
        setProdTip(g.tip || "");
        setProdSteps(g.steps || []);
        setProdMedia(g.media || []);
      }
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/setup-guides", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (!active) return;
        if (json?.success && json.data) {
          setData(json.data);
          loadTargetIntoForm(json.data, selectedTarget);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSwitchTarget = (nextTarget: string) => {
    setSelectedTarget(nextTarget);
    setStatusMessage(null);
    if (data) {
      loadTargetIntoForm(data, nextTarget);
    }
  };

  const handleUploadMediaFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setStatusMessage(null);

    const added: SetupMediaItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) continue;
      if (file.type.startsWith("video/") && file.size > 35 * 1024 * 1024) {
        setStatusMessage({
          type: "error",
          text: `${file.name} exceeds 35MB limit. Please compress or paste a cloud video URL.`,
        });
        continue;
      }

      try {
        const res = await uploadProductMediaFile(file);
        added.push({
          id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          url: res.url,
          type: res.isVideo ? "video" : "image",
          caption: mediaCaptionInput.trim() || file.name.replace(/\.[^.]+$/, ""),
        });
      } catch {
        setStatusMessage({ type: "error", text: `Failed uploading ${file.name}` });
      }
    }

    if (added.length > 0) {
      if (selectedTarget === "common") {
        setCommonMedia((prev) => [...prev, ...added]);
      } else {
        setProdMedia((prev) => [...prev, ...added]);
      }
      setMediaCaptionInput("");
      setStatusMessage({
        type: "success",
        text: `${added.length} setup media file(s) uploaded! Click "Save Setup Guide" below to publish to the main website.`,
      });
    }

    setIsUploading(false);
    e.target.value = "";
  };

  const handleAddMediaUrl = () => {
    const url = mediaUrlInput.trim();
    if (!url) return;
    const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(url) || url.includes("/video/");
    const item: SetupMediaItem = {
      id: `sm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      url,
      type: isVid ? "video" : "image",
      caption: mediaCaptionInput.trim() || undefined,
    };
    if (selectedTarget === "common") {
      setCommonMedia((prev) => [...prev, item]);
    } else {
      setProdMedia((prev) => [...prev, item]);
    }
    setMediaUrlInput("");
    setMediaCaptionInput("");
  };

  const handleRemoveMedia = (id: string) => {
    if (selectedTarget === "common") {
      setCommonMedia((prev) => prev.filter((m) => m.id !== id));
    } else {
      setProdMedia((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusMessage(null);

    try {
      const payload =
        selectedTarget === "common"
          ? {
              target: "common",
              commonWifiSteps,
              commonAppSteps,
              commonNote,
              commonMedia,
            }
          : {
              target: selectedTarget,
              guide: {
                id: selectedTarget,
                title: prodTitle,
                subtitle: prodSubtitle,
                tip: prodTip,
                steps: prodSteps,
                media: prodMedia,
              },
            };

      const res = await fetch("/api/setup-guides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setStatusMessage({ type: "error", text: json?.error || "Failed to save setup guide." });
      } else {
        setData(json.data);
        try {
          if ("BroadcastChannel" in window) {
            const ch = new BroadcastChannel("lim_setup_guides_sync");
            ch.postMessage({ ts: Date.now() });
            ch.close();
          }
        } catch {}
        setStatusMessage({
          type: "success",
          text: json.persistedToCloud
            ? "Saved & synced live to Setup Guide page across Mobile & Desktop!"
            : "Saved locally (cloud sync warning).",
        });
      }
    } catch {
      setStatusMessage({ type: "error", text: "Network error while saving setup guide." });
    } finally {
      setIsSaving(false);
    }
  };

  const activeMediaList = selectedTarget === "common" ? commonMedia : prodMedia;

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-neutral-500">
        Loading Setup Guides editor...
      </div>
    );
  }

  return (
    <div className="p-5 sm:p-8 max-w-[1440px] mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[20px] font-bold text-[#202223]">
            Setup Guides &amp; Tutorial Media
          </h1>
          <p className="text-xs text-[#616161]">
            Upload setup videos &amp; photos or customize step-by-step instructions for Wi-Fi / App setup and every product.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <a
            href="/setup-guide"
            target="_blank"
            className="px-3.5 py-2 rounded-lg bg-white border border-[#d4d4d4] text-xs font-semibold text-[#202223] hover:bg-neutral-50 transition-colors"
          >
            Preview Live Setup Guide ↗
          </a>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isUploading}
            className="px-4 py-2 rounded-lg bg-[#202223] hover:bg-black text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? "Saving..." : "Save Setup Guide"}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium border ${
            statusMessage.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-red-50 border-red-200 text-red-800"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Selector Tabs for Common vs Each Product */}
      <div className="bg-white rounded-xl border border-[#e3e3e3] p-4 shadow-2xs">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#616161] mb-2.5">
          Select Guide to Edit &amp; Upload Setup Media
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSwitchTarget("common")}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              selectedTarget === "common"
                ? "bg-[#202223] text-white border-[#202223]"
                : "bg-[#f6f6f7] text-[#303030] border-[#e3e3e3] hover:bg-[#ebebeb]"
            }`}
          >
            📶 Common Wi-Fi (WLED) &amp; App Setup
          </button>
          {products.map((prod) => (
            <button
              key={prod.id}
              type="button"
              onClick={() => handleSwitchTarget(prod.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                selectedTarget === prod.id
                  ? "bg-[#202223] text-white border-[#202223]"
                  : "bg-[#f6f6f7] text-[#303030] border-[#e3e3e3] hover:bg-[#ebebeb]"
              }`}
            >
              {prod.title}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Setup Photos & Videos Uploader */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#e3e3e3] p-5 space-y-5 shadow-2xs h-fit">
          <div>
            <h2 className="text-sm font-bold text-[#202223]">
              Upload Setup Videos &amp; Images
            </h2>
            <p className="text-xs text-[#616161] mt-0.5">
              Uploaded photos &amp; MP4/WebM walkthrough videos reflect directly on{" "}
              <code className="text-[11px] bg-neutral-100 px-1 rounded">/setup-guide</code>.
            </p>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={mediaCaptionInput}
              onChange={(e) => setMediaCaptionInput(e.target.value)}
              placeholder="Optional caption (e.g. Connecting WLED-AP in browser)"
              className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg outline-none focus:border-black"
            />

            <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#c9cccf] hover:border-black rounded-xl p-6 text-center cursor-pointer bg-[#fafafa] transition-colors">
              <span className="text-xs font-bold text-[#202223]">
                {isUploading ? "Uploading to Cloud Storage..." : "+ Upload Setup Photos / Videos"}
              </span>
              <span className="text-[11px] text-[#6d7175] mt-1">
                PNG, JPG, WebP, MP4, WebM, MOV (videos up to 35MB)
              </span>
              <input
                type="file"
                accept="image/*,video/*"
                multiple
                disabled={isUploading}
                onChange={handleUploadMediaFiles}
                className="hidden"
              />
            </label>

            <div className="flex gap-2">
              <input
                type="url"
                value={mediaUrlInput}
                onChange={(e) => setMediaUrlInput(e.target.value)}
                placeholder="Or paste image / video URL..."
                className="flex-1 px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg outline-none focus:border-black"
              />
              <button
                type="button"
                onClick={handleAddMediaUrl}
                className="px-3 py-2 bg-[#f1f2f3] hover:bg-[#e4e5e7] text-[#202223] text-xs font-semibold rounded-lg border border-[#d4d4d4] cursor-pointer"
              >
                Add URL
              </button>
            </div>
          </div>

          {/* Uploaded Media Preview List */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#616161]">
              Attached Media ({activeMediaList.length})
            </h3>
            {activeMediaList.length === 0 ? (
              <p className="text-xs text-[#8c9196] py-3">
                No setup photos or videos uploaded for this section yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {activeMediaList.map((m) => (
                  <div
                    key={m.id}
                    className="relative rounded-lg border border-[#e3e3e3] overflow-hidden bg-neutral-900 group"
                  >
                    <div className="aspect-video w-full">
                      {m.type === "video" ? (
                        <video src={m.url} controls className="w-full h-full object-cover" />
                      ) : (
                        <img src={m.url} alt={m.caption || "Setup media"} className="w-full h-full object-cover" />
                      )}
                    </div>
                    {m.caption && (
                      <div className="px-2 py-1.5 bg-white text-[11px] font-medium text-[#202223] truncate">
                        {m.caption}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveMedia(m.id)}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shadow cursor-pointer opacity-90 hover:opacity-100"
                      title="Delete setup media"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Step-by-Step Text Editor */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#e3e3e3] p-5 space-y-5 shadow-2xs">
          {selectedTarget === "common" ? (
            <>
              <h2 className="text-sm font-bold text-[#202223]">
                Common Wi-Fi &amp; App Basic Steps
              </h2>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  2.4 GHz Important Note
                </label>
                <textarea
                  rows={2}
                  value={commonNote}
                  onChange={(e) => setCommonNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg outline-none focus:border-black"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#616161]">
                    WLED Wi-Fi Steps (WLED-AP / wled1234)
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCommonWifiSteps((prev) => [...prev, { title: "", description: "" }])
                    }
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    + Add Step
                  </button>
                </div>
                {commonWifiSteps.map((s, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#f9fafb] border border-[#e3e3e3] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#616161]">Step {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCommonWifiSteps((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[11px] text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={s.title}
                      placeholder="Step title"
                      onChange={(e) => {
                        const val = e.target.value;
                        setCommonWifiSteps((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs font-semibold border border-[#d4d4d4] rounded-md bg-white"
                    />
                    <textarea
                      rows={2}
                      value={s.description}
                      placeholder="Detailed instructions"
                      onChange={(e) => {
                        const val = e.target.value;
                        setCommonWifiSteps((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, description: val } : item
                          )
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs border border-[#d4d4d4] rounded-md bg-white"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-2 border-t border-[#ececec]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#616161]">
                    LIGHTINMOTION App Layout &amp; Device Connection Steps
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setCommonAppSteps((prev) => [...prev, { title: "", description: "" }])
                    }
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    + Add Step
                  </button>
                </div>
                {commonAppSteps.map((s, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#f9fafb] border border-[#e3e3e3] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#616161]">Step {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setCommonAppSteps((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[11px] text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={s.title}
                      placeholder="Step title"
                      onChange={(e) => {
                        const val = e.target.value;
                        setCommonAppSteps((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs font-semibold border border-[#d4d4d4] rounded-md bg-white"
                    />
                    <textarea
                      rows={2}
                      value={s.description}
                      placeholder="Detailed instructions"
                      onChange={(e) => {
                        const val = e.target.value;
                        setCommonAppSteps((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, description: val } : item
                          )
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs border border-[#d4d4d4] rounded-md bg-white"
                    />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <h2 className="text-sm font-bold text-[#202223]">
                Product Setup Steps — {prodTitle || selectedTarget}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Guide Title
                  </label>
                  <input
                    type="text"
                    value={prodTitle}
                    onChange={(e) => setProdTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    value={prodSubtitle}
                    onChange={(e) => setProdSubtitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-1">
                  Pro Tip
                </label>
                <input
                  type="text"
                  value={prodTip}
                  onChange={(e) => setProdTip(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-[#d4d4d4] rounded-lg"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#616161]">
                    Step-by-Step Instructions ({prodSteps.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setProdSteps((prev) => [...prev, { title: "", description: "" }])
                    }
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    + Add Step
                  </button>
                </div>

                {prodSteps.map((s, idx) => (
                  <div key={idx} className="p-3 rounded-lg bg-[#f9fafb] border border-[#e3e3e3] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#616161]">Step {idx + 1}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProdSteps((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-[11px] text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      type="text"
                      value={s.title}
                      placeholder="Step title"
                      onChange={(e) => {
                        const val = e.target.value;
                        setProdSteps((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, title: val } : item))
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs font-semibold border border-[#d4d4d4] rounded-md bg-white"
                    />
                    <textarea
                      rows={2}
                      value={s.description}
                      placeholder="Detailed instructions"
                      onChange={(e) => {
                        const val = e.target.value;
                        setProdSteps((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, description: val } : item
                          )
                        );
                      }}
                      className="w-full px-3 py-1.5 text-xs border border-[#d4d4d4] rounded-md bg-white"
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
