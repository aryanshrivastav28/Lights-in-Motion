import { NextRequest, NextResponse } from "next/server";
import {
  getAllCustomOverrides,
  getMergedProduct,
  updateCustomProduct,
} from "@/lib/data/custom-catalog-store";
import { PRODUCT_CATALOG } from "@/lib/data/product-catalog";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (id) {
      const product = getMergedProduct(id);
      if (!product) {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      }
      return NextResponse.json({ success: true, product });
    }

    const overrides = getAllCustomOverrides();
    // Return unique products with overrides applied
    const uniqueProducts = Object.values(PRODUCT_CATALOG)
      .filter((product, index, self) => self.findIndex((p) => p.id === product.id) === index)
      .map((p) => ({
        ...p,
        ...(overrides[p.id] || {}),
      }));

    return NextResponse.json({ success: true, products: uniqueProducts, overrides });
  } catch (error) {
    console.error("Error in /api/products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { productId, updates } = body;

    if (!productId || !updates) {
      return NextResponse.json(
        { success: false, error: "Missing productId or updates payload" },
        { status: 400 }
      );
    }

    const updated = updateCustomProduct(productId, updates);

    return NextResponse.json({ success: true, product: updated });
  } catch (error) {
    console.error("Error updating product in /api/products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update product" },
      { status: 500 }
    );
  }
}
