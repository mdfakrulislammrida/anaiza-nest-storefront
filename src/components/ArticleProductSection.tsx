"use client";

import { useEffect, useRef } from "react";
import ProductCard from "@/components/ProductCard";
import { trackViewItemList } from "@/lib/tracking";
import { SHOP_BLOCK_ATTRIBUTE } from "@/lib/articleProducts";
import type { Product } from "@/lib/types";

// "Shop this article": the products the article links to, as the shop's own product cards (a square photo, the name, the price, "Order now" to the product page),
// at the end of the article. Only products that are active and in stock are passed in, and the section is not there at all when there are none (never an
// empty heading). The price of a card is held back until its live price is in (docs/product-price-freshness.md).
export default function ArticleProductSection({
  cards,
  settled,
  listName,
}: {
  cards: { slug: string; product: Product; priceReady: boolean }[];
  /** Every card's price is known (live, or as built after the wait). */
  settled: boolean;
  listName: string;
}) {
  const section = useRef<HTMLElement>(null);
  const reported = useRef(false);
  const ready = settled && cards.length > 0 && cards.every((card) => card.priceReady);

  // view_item_list once, when the section is on screen and its prices are known: the live prices.
  useEffect(() => {
    const element = section.current;
    if (!ready || reported.current || !element) return;

    const report = () => {
      reported.current = true;
      trackViewItemList(cards.map((card) => card.product), listName);
    };

    if (typeof IntersectionObserver === "undefined") {
      report();
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        if (!reported.current) report();
      }
    });
    observer.observe(element);

    return () => observer.disconnect();
    // The cards are read when it is reported; a later change in them must not report again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  if (cards.length === 0) return null;

  return (
    <section ref={section} {...{ [SHOP_BLOCK_ATTRIBUTE]: "" }} aria-labelledby="shop-this-article" className="mt-12 border-t border-linen pt-8">
      <h2 id="shop-this-article" className="font-serif text-h2 text-navy">
        Shop this article
      </h2>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 sm:gap-x-6">
        {cards.map((card) => (
          <ProductCard key={card.slug} product={card.product} imageRatio="1/1" cta="order" priceReady={card.priceReady} />
        ))}
      </div>
    </section>
  );
}
