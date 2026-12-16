"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatPrice } from "@/lib/format";
import { focalPosition, hasShopTable, phoneDot, shopTable } from "@/lib/homeSections";
import { priceView } from "@/lib/pricing";
import { FOCUS, SectionHeading, SectionPicture } from "./SectionParts";

const SIZES = "(min-width: 1280px) 1232px, 100vw";

// "Shop the table": one photograph with up to five product dots. A dot is a 44 px round button named after its product; the chosen one has a gold
// ring and its card shows the picture, the name, the price (the old one struck through on a sale) and "View piece →" to the product page. Wide
// screens: the 2:1 picture, the card bottom right over it. Phone: the 4:5 phone picture (or the wide one cut at its focal point), each dot at its
// phone position, the card under the picture. There is no cart button here: the product page is where options and stock are chosen, so nothing
// is added at a price or in a form that may be wrong (and no add_to_cart event comes from this section).
export default function ShopTableSection({ settings, sectionId }: { settings: unknown; sectionId: number }) {
  const data = shopTable(settings);
  const [selected, setSelected] = useState(0);
  const table = useRef<HTMLDivElement>(null);

  // The first time the picture comes into view, the dots pulse twice (CSS only, see .dot-pulse in globals.css; none with reduced motion).
  useEffect(() => {
    const el = table.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          el.dataset.pulse = "true";
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!hasShopTable(data) || !data.desktop) return null;

  const desktop = data.desktop;
  const current = data.dots[Math.min(selected, data.dots.length - 1)];
  const titleId = `shop-table-${sectionId}`;
  const price = priceView(current.product.price, current.product.sale_price);

  const card = (
    <div data-dot-card className="flex items-center gap-4 rounded-btn border border-linen bg-ivory p-3 sm:w-80">
      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-btn bg-linen">
        {current.product.image && (
          // eslint-disable-next-line @next/next/no-img-element -- next/image is inert under images.unoptimized.
          <img src={current.product.image} alt="" width={80} height={80} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        )}
      </div>
      <div className="min-w-0">
        <p className="line-clamp-2 text-card-name text-charcoal">{current.product.name}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
          <span className="text-card-price text-navy">{formatPrice(price.current)}</span>
          {price.old !== null && <span className="text-caption text-stone line-through">{formatPrice(price.old)}</span>}
        </p>
        {/* A plain <a>: /product/<slug> is served by one static shell that only resolves on a real page load (as on every product card). */}
        <a href={`/product/${current.product.slug}`} className={`mt-1 inline-flex min-h-11 items-center text-button text-navy underline-offset-4 hover:underline ${FOCUS}`}>
          View piece →
        </a>
      </div>
    </div>
  );

  return (
    <section aria-labelledby={data.title ? titleId : undefined} aria-label={data.title ? undefined : "Shop the table"} className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
      <SectionHeading eyebrow={data.eyebrow} title={data.title} id={titleId}>
        <p className="mt-2 text-body text-stone">
          <span className="sm:hidden">Tap a dot to see each piece.</span>
          <span className="hidden sm:inline">Click a dot to see each piece.</span>
        </p>
      </SectionHeading>

      <div className="relative">
        <div ref={table} className="dot-pulse relative aspect-[4/5] overflow-hidden rounded-btn bg-linen sm:aspect-[2/1]">
          <picture>
            {data.mobile && <source media="(max-width: 639px)" srcSet={data.mobile.srcset || data.mobile.src} sizes="100vw" />}
            <SectionPicture
              image={desktop}
              sizes={SIZES}
              focal={false}
              className="absolute inset-0 [object-position:var(--phone-focal,var(--focal))] sm:[object-position:var(--focal)]"
              // The phone picture has its own focal point; without one, the wide picture is cut at its own on a phone too.
              style={{ "--focal": focalPosition(desktop), ...(data.mobile ? { "--phone-focal": focalPosition(data.mobile) } : {}) } as CSSProperties}
            />
          </picture>

          {data.dots.map((dot, index) => {
            const phone = phoneDot(dot, data);
            const active = index === Math.min(selected, data.dots.length - 1);
            const style = {
              "--x": `${dot.x}%`,
              "--y": `${dot.y}%`,
              "--mx": `${phone?.x ?? dot.x}%`,
              "--my": `${phone?.y ?? dot.y}%`,
            } as CSSProperties;

            return (
              <button
                key={`${dot.product.id}-${index}`}
                type="button"
                data-dot={index}
                aria-label={dot.product.name}
                aria-pressed={active}
                onClick={() => setSelected(index)}
                style={style}
                data-round className={`absolute left-[var(--mx)] top-[var(--my)] flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-ivory/90 text-navy sm:left-[var(--x)] sm:top-[var(--y)] ${phone ? "" : "max-sm:hidden"} ${active ? "ring-2 ring-gold ring-offset-2 ring-offset-ivory" : ""} ${FOCUS}`}
              >
                <span data-round aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-navy" />
              </button>
            );
          })}
        </div>

        <div className="mt-4 sm:absolute sm:bottom-6 sm:right-6 sm:mt-0" aria-live="polite">
          {card}
        </div>
      </div>
    </section>
  );
}
