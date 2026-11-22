// What a product page shows, and when: the page is built from the API as it was at build time ("baked"); once it has loaded, the live product is fetched and
// that is what the visitor sees. Plain rules (no browser), so they can be tested.
import { pricedView, type PriceView } from "./pricing.ts";

/** How long the price, stock and SKU stay as a quiet placeholder while the live product is fetched; after that the baked ones are shown (the API may be down). */
export const LIVE_WAIT_MS = 3000;

/** Tries to load once more after a short pause when the first try fails (a dropped connection, a busy moment). Never more than `attempts` tries. */
export async function loadWithRetry<T>(
  load: () => Promise<T>,
  { attempts = 2, delayMs = 800, sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)) }: { attempts?: number; delayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await load();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(delayMs);
    }
  }

  throw lastError;
}

/**
 * The variant the page is on, taken from the CURRENT product (never kept as an object from an earlier one): the one that was chosen, by its id, else the
 * first. So the first render and every later one agree, and a product refreshed from the API brings its own variants' prices and stock with it.
 */
export function resolveVariant<V extends { id: number }>(variants: V[] | null | undefined, selectedId: number | null): V | null {
  if (!variants || variants.length === 0) return null;

  return variants.find((variant) => variant.id === selectedId) ?? variants[0];
}

type Priced = Parameters<typeof pricedView>[0];
type VariantPriced = NonNullable<Parameters<typeof pricedView>[1]>;

/**
 * The price shown for a variant: its own when it has one (with its own sale), else the product's. The same rule as the API's. Nothing is made up or rounded.
 */
export function shownPrice(product: Priced, variant: VariantPriced | null): PriceView {
  return pricedView(product, variant);
}

/**
 * The product as the page's view_item / ViewContent event should describe it: the same, with the price the page shows for the variant it opens on. (The
 * event's item id is already the first variant's SKU, so this makes the value match it.)
 */
export function viewItemProduct<
  P extends Priced & { effective_price: number; variants?: (VariantPriced & { id: number })[] },
>(product: P): P {
  const variant = resolveVariant(product.variants, null);

  return { ...product, effective_price: shownPrice(product, variant).current };
}

/** What the buy buttons say and can do. Until the live product is in (or the wait is over) nothing is bought at a price that may be out of date. */
export function buyState(stockQuantity: number, pending: boolean): { canBuy: boolean; inStock: boolean } {
  const inStock = pending ? true : stockQuantity > 0;

  return { inStock, canBuy: !pending && stockQuantity > 0 };
}
