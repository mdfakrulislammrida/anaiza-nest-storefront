"use client";

import { useEffect, useRef, useState } from "react";
import { getProductLive, getProducts } from "@/lib/api";
import { noteViewed } from "@/lib/checkoutSession";
import { countProductView } from "@/lib/countShopEvent";
import { LIVE_WAIT_MS, loadWithRetry, viewItemProduct } from "@/lib/liveProduct";
import { trackViewItem } from "@/lib/tracking";
import ProductDetail from "./ProductDetail";
import type { Product, ReviewsPage } from "@/lib/types";

// The static page is built from the API as it was at build time, so its price, stock and variants can be out of date. Once the page has loaded, the
// LIVE product is fetched (one more try after a short pause if the first fails) and that is what the visitor sees: until it is in, the price, the stock
// words and the SKU are a quiet placeholder that keeps their room (no price jump), and nothing can be bought at a price that may be stale. If the API
// does not answer within LIVE_WAIT_MS the page shows what it was built with (and swaps to the live product if it arrives later). The view_item /
// ViewContent event waits for the same moment, and carries the price the page shows.
export default function ProductDetailClient({
  initialProduct,
  initialRelated,
  initialReviews = null,
}: {
  initialProduct: Product;
  initialRelated: Product[];
  initialReviews?: ReviewsPage | null;
}) {
  const [product, setProduct] = useState(initialProduct);
  const [related, setRelated] = useState(initialRelated);
  // "pending" in the static HTML and on the first client render (they must match), then "live", or "fallback" when the API did not answer in time.
  const [phase, setPhase] = useState<"pending" | "live" | "fallback">("pending");
  const viewed = useRef<string | null>(null);

  useEffect(() => {
    noteViewed(initialProduct.id);
  }, [initialProduct.id]);

  useEffect(() => {
    let cancelled = false;
    // Reset for a different product (the same component instance can be reused when the route changes).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPhase("pending");

    const giveUp = window.setTimeout(() => {
      if (!cancelled) setPhase((current) => (current === "pending" ? "fallback" : current));
    }, LIVE_WAIT_MS);

    loadWithRetry(() => getProductLive(initialProduct.slug))
      .then(async (fresh) => {
        if (cancelled) return;
        window.clearTimeout(giveUp);
        setProduct(fresh);
        setPhase("live");

        const relatedRes = await getProducts({ category: fresh.category.slug, per_page: 5 }).catch(() => null);
        if (!cancelled && relatedRes) {
          setRelated(relatedRes.data.filter((p) => p.id !== fresh.id).slice(0, 4));
        }
      })
      .catch(() => {
        // Both tries failed: the API is not answering, so there is nothing more to wait for. The page shows what it was built with (and swaps to the
        // live product if a later visit's refresh succeeds).
        if (cancelled) return;
        window.clearTimeout(giveUp);
        setPhase((current) => (current === "pending" ? "fallback" : current));
      });

    return () => {
      cancelled = true;
      window.clearTimeout(giveUp);
    };
  }, [initialProduct.slug]);

  // view_item once per page, when the price is known to the page: the live one, else (API down) the built one. Never twice.
  useEffect(() => {
    if (phase === "pending" || viewed.current === initialProduct.slug) return;
    viewed.current = initialProduct.slug;
    trackViewItem(viewItemProduct(product));
    countProductView(initialProduct.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fire once for the product this page loaded with; a later refresh must not fire it again
  }, [phase, initialProduct.slug]);

  return <ProductDetail product={product} related={related} reviews={initialReviews} pending={phase === "pending"} />;
}
