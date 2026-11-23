// The small product card inside an article's text, as HTML (it is placed in the article's own HTML, so it is in the static page for crawlers and for visitors
// without JavaScript). Pure text: the caller gives it the product's name, picture and the price already written ("৳1,450"). The price is held back (kept
// room, not shown) until the live one is in; a script then writes the live price into the marked elements (data-card-*).
import { SHOP_BLOCK_ATTRIBUTE, escapeHtml } from "./articleProducts.ts";

export interface InlineCardInput {
  slug: string;
  name: string;
  /** The picture's sizes, if the product has one. */
  image: { url: string; url_400?: string | null; url_800?: string | null } | null;
  priceText: string;
  /** The regular price, struck through, when the product is on sale. */
  oldPriceText: string | null;
}

/** One card. Fixed height, so a price arriving (or a card going) moves nothing around it. */
export function articleInlineCardHtml(input: InlineCardInput): string {
  const href = `/product/${encodeURIComponent(input.slug)}`;
  const name = escapeHtml(input.name);
  const image = input.image;
  const srcSet = image ? [image.url_400 ? `${image.url_400} 400w` : null, image.url_800 ? `${image.url_800} 800w` : null].filter(Boolean).join(", ") : "";

  const picture = image
    ? `<img src="${escapeHtml(image.url_400 || image.url)}"${srcSet ? ` srcset="${escapeHtml(srcSet)}" sizes="80px"` : ""} alt="" width="80" height="80" loading="lazy" decoding="async" class="h-20 w-20 object-cover">`
    : "";

  return (
    `<aside ${SHOP_BLOCK_ATTRIBUTE} data-article-card="${escapeHtml(input.slug)}" aria-label="Product: ${name}" class="an-article-card my-6 flex h-[6.5rem] items-center gap-4 rounded-btn border border-linen bg-ivory p-3">` +
    `<a href="${href}" tabindex="-1" aria-hidden="true" class="block h-20 w-20 shrink-0 overflow-hidden bg-linen">${picture}</a>` +
    `<div class="min-w-0 flex-1">` +
    `<a href="${href}" data-card-name class="line-clamp-2 text-card-name text-charcoal">${name}</a>` +
    `<div class="mt-1 flex flex-wrap items-baseline gap-x-2">` +
    `<span data-card-price data-live-pending class="invisible text-card-price text-navy">${escapeHtml(input.priceText)}</span>` +
    `<span data-card-old data-live-pending class="invisible text-caption text-stone line-through">${input.oldPriceText ? escapeHtml(input.oldPriceText) : ""}</span>` +
    `</div></div></aside>`
  );
}
