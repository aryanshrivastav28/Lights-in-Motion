import { cache } from "react";
import { DetailedProduct, PRODUCT_CATALOG } from "./product-catalog";
import { getCloudValue, setCloudValue } from "./cloud-store";
import { getExistingMediaIds } from "./media-store";

export interface CatalogCloudState {
  overrides: Record<string, Partial<DetailedProduct> & { updatedAt?: number }>;
  customProducts: DetailedProduct[];
  deletedIds: string[];
}

const CATALOG_KV_KEY = "lim_catalog_state_v1";

const DEFAULT_STATE: CatalogCloudState = {
  overrides: {},
  customProducts: [],
  deletedIds: [],
};

export function resolveCanonicalId(idOrSlug: string): string {
  const lower = idOrSlug.toLowerCase();
  const aliasMap: Record<string, string> = {
    "cloud-lights": "cloudlights",
    "custom-sync-lights": "custom-strip-light",
    "hdmi-sync-box": "sync-box",
  };
  if (aliasMap[lower]) return aliasMap[lower];
  const base = PRODUCT_CATALOG[idOrSlug] || PRODUCT_CATALOG[lower];
  return base ? base.id : idOrSlug;
}

export const getCatalogState = cache(async (): Promise<CatalogCloudState> => {
  const state = await getCloudValue<CatalogCloudState>(CATALOG_KV_KEY, DEFAULT_STATE);
  return {
    overrides: state?.overrides || {},
    customProducts: Array.isArray(state?.customProducts) ? state.customProducts : [],
    deletedIds: Array.isArray(state?.deletedIds) ? state.deletedIds : [],
  };
});

export async function getAllCustomOverrides(): Promise<
  Record<string, Partial<DetailedProduct> & { updatedAt?: number }>
> {
  const state = await getCatalogState();
  return state.overrides;
}

function extractMediaApiId(url?: string): string | null {
  if (!url || !url.startsWith("/api/media/")) return null;
  const raw = url.slice("/api/media/".length).split("?")[0];
  const id = raw.replace(/\.[a-zA-Z0-9]+$/, "");
  return id || null;
}

function collectMediaIdsFromState(
  overrides: Record<string, Partial<DetailedProduct>>,
  customProducts: DetailedProduct[]
): string[] {
  const ids: string[] = [];
  const collectUrl = (u?: string) => {
    const id = extractMediaApiId(u);
    if (id) ids.push(id);
  };
  for (const ov of Object.values(overrides)) {
    ov?.images?.forEach(collectUrl);
    collectUrl(ov?.video);
  }
  for (const cp of customProducts) {
    cp?.images?.forEach(collectUrl);
    collectUrl(cp?.video);
  }
  return ids;
}

function sanitizeMergedMedia(
  product: DetailedProduct,
  fallbackBase: DetailedProduct | undefined,
  existingMediaIds: Set<string>
): DetailedProduct {
  const filterUrl = (u?: string) => {
    if (!u) return false;
    const mid = extractMediaApiId(u);
    return mid ? existingMediaIds.has(mid) : true;
  };

  const validImages = Array.from(new Set((product.images || []).filter(filterUrl)));
  const finalImages =
    validImages.length > 0
      ? validImages
      : fallbackBase?.images
        ? Array.from(new Set(fallbackBase.images))
        : [];

  const finalVideo = filterUrl(product.video)
    ? product.video
    : fallbackBase?.video || undefined;

  return {
    ...product,
    images: finalImages,
    video: finalVideo,
  };
}

export const getAllMergedProducts = cache(async (): Promise<DetailedProduct[]> => {
  const state = await getCatalogState();
  const deletedSet = new Set(state.deletedIds.map((id) => resolveCanonicalId(id)));
  const referencedMediaIds = collectMediaIdsFromState(state.overrides, state.customProducts);
  const existingMediaIds = await getExistingMediaIds(referencedMediaIds);

  const baseUnique = Object.values(PRODUCT_CATALOG).filter(
    (product, index, self) => self.findIndex((p) => p.id === product.id) === index
  );

  const mergedBase = baseUnique
    .filter((p) => !deletedSet.has(p.id))
    .map((p) => {
      const ov = state.overrides[p.id] || state.overrides[p.slug];
      if (!ov) return p;
      return sanitizeMergedMedia(
        {
          ...p,
          ...ov,
          images: ov.images !== undefined ? Array.from(new Set(ov.images)) : p.images,
        },
        p,
        existingMediaIds
      );
    });

  const mergedCustom = state.customProducts
    .filter((p) => !deletedSet.has(p.id))
    .map((p) => {
      const ov = state.overrides[p.id] || state.overrides[p.slug];
      if (!ov) return sanitizeMergedMedia(p, undefined, existingMediaIds);
      return sanitizeMergedMedia(
        {
          ...p,
          ...ov,
          images: ov.images !== undefined ? Array.from(new Set(ov.images)) : p.images,
        },
        p,
        existingMediaIds
      );
    });

  return [...mergedBase, ...mergedCustom];
});

export const getMergedProduct = cache(async (id: string): Promise<DetailedProduct | null> => {
  const state = await getCatalogState();
  const canonicalId = resolveCanonicalId(id);
  const deletedSet = new Set(state.deletedIds.map((d) => resolveCanonicalId(d)));

  if (deletedSet.has(canonicalId)) {
    return null;
  }

  const base =
    PRODUCT_CATALOG[canonicalId] ||
    PRODUCT_CATALOG[id] ||
    PRODUCT_CATALOG[id.toLowerCase()] ||
    state.customProducts.find((p) => p.id === canonicalId || p.slug === id);

  if (!base) return null;

  const override = state.overrides[canonicalId] || state.overrides[id] || state.overrides[base.slug];
  if (!override) return base;

  const referencedIds = collectMediaIdsFromState({ [canonicalId]: override }, []);
  const existingMediaIds = await getExistingMediaIds(referencedIds);

  return sanitizeMergedMedia(
    {
      ...base,
      ...override,
      images: override.images !== undefined ? Array.from(new Set(override.images)) : base.images,
    },
    base,
    existingMediaIds
  );
});

export async function updateCustomProduct(
  id: string,
  updates: Partial<DetailedProduct> & { updatedAt?: number }
): Promise<{
  product: DetailedProduct;
  persistedToCloud: boolean;
  provider: string;
  error?: string;
}> {
  const state = await getCatalogState();
  const canonicalId = resolveCanonicalId(id);

  // If resurrecting a deleted id via explicit create/update
  state.deletedIds = state.deletedIds.filter((d) => resolveCanonicalId(d) !== canonicalId);

  const base =
    PRODUCT_CATALOG[canonicalId] ||
    PRODUCT_CATALOG[id] ||
    PRODUCT_CATALOG[id.toLowerCase()] ||
    state.customProducts.find((p) => p.id === canonicalId || p.slug === id);

  const cleanUpdates: Partial<DetailedProduct> & { updatedAt?: number } = {
    ...updates,
    updatedAt: updates.updatedAt || Date.now(),
  };

  if (cleanUpdates.images !== undefined) {
    cleanUpdates.images = Array.from(new Set(cleanUpdates.images));
  }

  // Recompute basePriceInINR from first variant if variants were updated and basePrice wasn't explicitly specified
  if (
    Array.isArray(cleanUpdates.variants) &&
    cleanUpdates.variants.length > 0 &&
    cleanUpdates.basePriceInINR === undefined
  ) {
    cleanUpdates.basePriceInINR = Math.min(
      ...cleanUpdates.variants.map((v) => Number(v.priceInINR) || 0)
    );
  }

  state.overrides[canonicalId] = {
    ...(state.overrides[canonicalId] || {}),
    ...cleanUpdates,
  };

  // Sync aliases if base has alternate keys
  if (canonicalId === "cloudlights") state.overrides["cloud-lights"] = state.overrides[canonicalId];
  if (canonicalId === "custom-strip-light")
    state.overrides["custom-sync-lights"] = state.overrides[canonicalId];
  if (canonicalId === "sync-box") state.overrides["hdmi-sync-box"] = state.overrides[canonicalId];

  // If it's a brand-new product not in PRODUCT_CATALOG, add/update customProducts
  if (!PRODUCT_CATALOG[canonicalId]) {
    const existingIdx = state.customProducts.findIndex((p) => p.id === canonicalId);
    const fullProduct = {
      ...(base || {}),
      ...cleanUpdates,
      id: canonicalId,
      slug: (cleanUpdates.slug || canonicalId) as string,
    } as DetailedProduct;

    if (existingIdx !== -1) {
      state.customProducts[existingIdx] = fullProduct;
    } else {
      state.customProducts.push(fullProduct);
    }
  }

  const persistResult = await setCloudValue(CATALOG_KV_KEY, state);

  const mergedProduct = {
    ...(base || {}),
    ...state.overrides[canonicalId],
  } as DetailedProduct;

  return {
    product: mergedProduct,
    ...persistResult,
  };
}

export async function deleteCatalogProduct(id: string): Promise<{
  success: boolean;
  persistedToCloud: boolean;
  provider: string;
}> {
  const state = await getCatalogState();
  const canonicalId = resolveCanonicalId(id);

  if (!state.deletedIds.includes(canonicalId)) {
    state.deletedIds.push(canonicalId);
  }
  state.customProducts = state.customProducts.filter(
    (p) => p.id !== canonicalId && p.slug !== id
  );
  delete state.overrides[canonicalId];
  delete state.overrides[id];

  const persistResult = await setCloudValue(CATALOG_KV_KEY, state);
  return {
    success: true,
    persistedToCloud: persistResult.persistedToCloud,
    provider: persistResult.provider,
  };
}
