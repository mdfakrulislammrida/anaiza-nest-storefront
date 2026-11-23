import type { Metadata } from "next";
import { Suspense } from "react";
import { getProducts } from "@/lib/api";
import { saleKind } from "@/lib/preorder";
import ProductListing from "@/components/ProductListing";
import ProductListingFallback from "@/components/ProductListingFallback";
import ShopCategoryRedirect from "@/components/ShopCategoryRedirect";

export const metadata: Metadata = {
  alternates: { canonical: "/shop" },
  title: "All gifts",
  description: "Browse the full Anaiza Nest gift catalog.",
};

export default async function ShopPage() {
  // First page at build time (same query the client makes), so the cards are in the static HTML.
  const initialResult = await getProducts({ page: 1, per_page: 24 }).catch(() => null);
  // A chip to the pre-orders while there is something to pre-order (as of this build).
  const preorderCount = await getProducts({ preorder: true, per_page: 24 })
    .then((result) => result.data.filter((product) => saleKind(product) === "preorder").length)
    .catch(() => 0);

  return (
    <div>
      <div className="border-b border-linen bg-linen">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h1 className="font-serif text-charcoal text-h1">All gifts</h1>
          <p className="mt-2 text-body text-charcoal/70">
            Browse the full Anaiza Nest gift catalog.
          </p>
          {preorderCount > 0 && (
            <a
              href="/pre-orders"
              className="mt-4 inline-flex min-h-11 items-center rounded-btn border border-navy px-4 text-button text-navy transition-colors hover:bg-ivory"
            >
              Pre-orders ({preorderCount})
            </a>
          )}
        </div>
      </div>

      <Suspense
        fallback={
          <ProductListingFallback result={initialResult} breadcrumbLabel="Shop" basePath="/shop" />
        }
      >
        <ShopCategoryRedirect />
        <ProductListing breadcrumbLabel="Shop" initialResult={initialResult} />
      </Suspense>
    </div>
  );
}
