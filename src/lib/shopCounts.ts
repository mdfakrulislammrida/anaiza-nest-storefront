// What the shop itself counts for its own dashboard: products looked at, products put in a cart, and searches. Pure rules (no browser, no network), so they can
// be tested; countShopEvent.ts is the browser side.
//
// Each thing counts once a visit (the browser tab's session). What is sent is only the event: no visitor id, no cookie, no address of the page. The server adds
// one to a daily total and keeps nothing else.

import { isTrackableSearch } from "./trackingPrivacy.ts";

export type ShopEvent =
  | { type: "product_view" | "add_to_cart"; product_id: number }
  | { type: "search"; term: string; results: number };

/** The most things remembered as already counted in one visit; past this the oldest are forgotten. */
export const MAX_REMEMBERED = 300;

/** A search as it is reported, or null when it is not counted: an empty one, or one that looks like an email address or a phone number. */
export function searchEvent(term: string | null | undefined, results: number): ShopEvent | null {
  const clean = (term ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!isTrackableSearch(clean) || !Number.isInteger(results) || results < 0) return null;

  return { type: "search", term: clean.slice(0, 80), results };
}

/**
 * A search result counts only for the shop's plain list: with a price range, a tag or a category on top, "nothing found" may be the filter's doing, not the
 * shop missing something people want.
 */
export function isPlainSearch(list: { search?: string; tag?: string; minPrice?: number; maxPrice?: number; page: number; fixed: boolean }): boolean {
  return Boolean(list.search) && !list.tag && list.minPrice === undefined && list.maxPrice === undefined && list.page === 1 && !list.fixed;
}

export function eventKey(event: ShopEvent): string {
  return event.type === "search" ? `s:${event.term}` : `${event.type === "product_view" ? "v" : "c"}:${event.product_id}`;
}

/** The list of what has been counted, with this event added, or null when it had been counted already. */
export function rememberEvent(counted: string[], event: ShopEvent): string[] | null {
  const key = eventKey(event);

  return counted.includes(key) ? null : [...counted, key].slice(-MAX_REMEMBERED);
}
