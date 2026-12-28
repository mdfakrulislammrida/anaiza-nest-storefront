// The browser side of shopCounts.ts: remembers for this visit what has been counted, and sends the rest. Failures are silent: counting must never get in the way
// of the shop.

import { sendShopEvent } from "./api";
import { rememberEvent, searchEvent, type ShopEvent } from "./shopCounts";
import { parseStringList } from "./storedState";

const COUNTED_KEY = "anaiza-counted-events";
let counted: string[] | null = null;

// In opt-in cookie mode nothing is written to the browser for this (the same rule as the checkout stages): a reload may then count again.
function mayRemember(): boolean {
  return window.anaizaConsent?.optIn !== true;
}

function countedBefore(): string[] {
  if (counted !== null) return counted;

  try {
    return mayRemember() ? parseStringList(window.sessionStorage.getItem(COUNTED_KEY)) : [];
  } catch {
    return [];
  }
}

function count(event: ShopEvent | null): void {
  if (typeof window === "undefined" || event === null) return;

  const next = rememberEvent(countedBefore(), event);
  if (next === null) return;
  counted = next;

  try {
    if (mayRemember()) window.sessionStorage.setItem(COUNTED_KEY, JSON.stringify(next));
  } catch {
    // Still remembered until the page is reloaded.
  }

  void sendShopEvent(event);
}

export function countProductView(productId: number): void {
  count({ type: "product_view", product_id: productId });
}

export function countAddToCart(productId: number): void {
  count({ type: "add_to_cart", product_id: productId });
}

export function countSearch(term: string, results: number): void {
  count(searchEvent(term, results));
}
