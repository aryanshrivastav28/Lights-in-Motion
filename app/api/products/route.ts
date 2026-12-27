import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/security/admin-auth";
import {
  getAllMergedProducts,
  getCatalogState,
  getMergedProduct,
  updateCustomProduct,
  deleteCatalogProduct,
} from "@/lib/data/custom-catalog-store";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (id) {
      const product = await getMergedProduct(id);
      if (!product) {
        return NextResponse.json({ success: false, error: "Product not found" }, { status: 404 });
      }
      return NextResponse.json(
        { success: true, product },
        { headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    const [products, state] = await Promise.all([
      getAllMergedProducts(),
      getCatalogState(),
    ]);

    return NextResponse.json(
      {
        success: true,
        products,
        overrides: state.overrides,
        customProducts: state.customProducts,
        deletedIds: state.deletedIds,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Error in /api/products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch products" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { productId, updates } = body;

    if (!productId || !updates) {
      return NextResponse.json(
        { success: false, error: "Missing productId or updates payload" },
        { status: 400 }
      );
    }

    const result = await updateCustomProduct(productId, updates);
    try {
      revalidatePath("/");
      revalidatePath("/store");
      revalidatePath("/setup-guide");
      revalidatePath(`/products/${result.product.slug || productId}`);
      revalidatePath(`/product/${result.product.slug || productId}`);
      revalidatePath("/products/[id]", "page");
      revalidatePath("/product/[id]", "page");
    } catch {}

    return NextResponse.json(
      {
        success: true,
        product: result.product,
        persistedToCloud: result.persistedToCloud,
        provider: result.provider,
        syncWarning: result.error,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    console.error("Error updating product in /api/products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to update product" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("id");

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "Missing product id" },
        { status: 400 }
      );
    }

    const result = await deleteCatalogProduct(productId);
    try {
      revalidatePath("/");
      revalidatePath("/store");
      revalidatePath("/setup-guide");
      revalidatePath("/products/[id]", "page");
      revalidatePath("/product/[id]", "page");
    } catch {}
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    console.error("Error deleting product in /api/products:", error);
    return NextResponse.json(
      { success: false, error: "Failed to delete product" },
      { status: 500 }
    );
  }
}
