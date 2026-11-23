import type { Metadata } from "next";
import { Suspense } from "react";
import { getProducts } from "@/lib/api";
import { saleKind } from "@/lib/preorder";
import ProductListing from "@/components/ProductListing";
import ProductListingFallback from "@/components/ProductListingFallback";

export const metadata: Metadata = {
  alternates: { canonical: "/pre-orders" },
  title: "Pre-orders",
  description: "Pieces that have not arrived yet. Reserve yours now and pay cash on delivery when it arrives.",
};

export default async function PreordersPage() {
  // First page at build time (the same query the client makes), so the cards are in the static HTML. Only what can still be pre-ordered is kept: an API that
  // does not know the pre-order filter would answer with every product.
  const initialResult = await getProducts({ preorder: true, page: 1, per_page: 24 })
    .then((result) => ({ ...result, data: result.data.filter((product) => saleKind(product) === "preorder") }))
    .catch(() => null);

  return (
    <div>
      <div className="border-b border-linen bg-linen">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h1 className="font-serif text-charcoal text-h1">Pre-orders</h1>
          <p className="mt-2 text-body text-charcoal/70">
            Not here yet, and yours to reserve. Pay cash on delivery when it arrives: no advance. We will call or message you when it is ready.
          </p>
        </div>
      </div>

      <Suspense
        fallback={
          <ProductListingFallback
            result={initialResult}
            breadcrumbLabel="Pre-orders"
            basePath="/pre-orders"
            emptyTitle="No pre-orders right now"
            emptyText="Nothing is waiting to arrive at the moment. Have a look at everything that is ready to give."
            emptyLink={{ href: "/shop", label: "Browse the shop" }}
          />
        }
      >
        <ProductListing
          breadcrumbLabel="Pre-orders"
          initialResult={initialResult}
          fixedParams={{ preorder: true }}
          emptyTitle="No pre-orders right now"
          emptyText="Nothing is waiting to arrive at the moment. Have a look at everything that is ready to give."
          emptyLink={{ href: "/shop", label: "Browse the shop" }}
        />
      </Suspense>
    </div>
  );
}
