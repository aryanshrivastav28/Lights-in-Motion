import fs from "fs";
import path from "path";
import { DetailedProduct, PRODUCT_CATALOG } from "./product-catalog";

const STORE_PATH =
  process.env.VERCEL || process.env.NODE_ENV === "production"
    ? path.join("/tmp", "custom-products.json")
    : path.join(process.cwd(), "lib", "data", "custom-products.json");

// In-memory runtime cache for serverless execution
let inMemoryOverrides: Record<string, Partial<DetailedProduct>> = {};

// Helper to load overrides safely
function loadOverrides(): Record<string, Partial<DetailedProduct>> {
  try {
    if (Object.keys(inMemoryOverrides).length > 0) {
      return inMemoryOverrides;
    }
    if (fs.existsSync(STORE_PATH)) {
      const content = fs.readFileSync(STORE_PATH, "utf-8");
      inMemoryOverrides = JSON.parse(content || "{}");
      return inMemoryOverrides;
    }
  } catch (err) {
    console.error("Failed to read custom-products.json:", err);
  }
  return inMemoryOverrides;
}

// Helper to persist overrides safely
function saveOverrides(overrides: Record<string, Partial<DetailedProduct>>) {
  inMemoryOverrides = overrides;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(overrides, null, 2), "utf-8");
  } catch (err) {
    console.warn("Could not write to local file on serverless filesystem, kept in memory:", err);
  }
}

export function getAllCustomOverrides(): Record<string, Partial<DetailedProduct>> {
  return loadOverrides();
}

export function getMergedProduct(id: string): DetailedProduct | null {
  const base = PRODUCT_CATALOG[id] || PRODUCT_CATALOG[id.toLowerCase()];
  if (!base) return null;

  const overrides = loadOverrides();
  const override = overrides[id] || overrides[base.id];
  if (!override) return base;

  return {
    ...base,
    ...override,
  };
}

export function updateCustomProduct(id: string, updates: Partial<DetailedProduct>): DetailedProduct {
  const overrides = loadOverrides();
  const base = PRODUCT_CATALOG[id] || PRODUCT_CATALOG[id.toLowerCase()];
  const canonicalId = base ? base.id : id;

  overrides[canonicalId] = {
    ...(overrides[canonicalId] || {}),
    ...updates,
  };

  saveOverrides(overrides);

  // Also patch runtime PRODUCT_CATALOG
  if (PRODUCT_CATALOG[canonicalId]) {
    PRODUCT_CATALOG[canonicalId] = {
      ...PRODUCT_CATALOG[canonicalId],
      ...updates,
    };
  }

  return {
    ...(base || {}),
    ...updates,
  } as DetailedProduct;
}
