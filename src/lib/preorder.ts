// Pre-orders: a product that has not arrived yet can be ordered on the site (cash on delivery only); the shop marks each order ready by hand. Plain rules, no
// imports, so the node tests can load them. The facts (that a product is a pre-order, its expected date, how many can still be ordered) always come from the
// API; nothing here makes one up, and a date is only ever "expected around", never promised.

/** The short note on the product page and at checkout. Plain and warm: no advance, no online payment, nothing automatic. */
export const PREORDER_NOTE = "Pay cash on delivery when it arrives. No advance needed. We will call or message you when it is ready.";

/** "Only N left to pre-order" shows at this many or fewer. */
export const PREORDER_LOW_AT = 5;

/** What the server says when the two kinds are in one cart (the storefront says the same before it gets that far). */
export const MIXED_CART_MESSAGE = "Pre-orders and items that are ready to ship are checked out separately. Please order them one after the other.";

export interface PreorderFields {
  is_preorder?: boolean | null;
  preorder_expected_date?: string | null;
  preorder_note?: string | null;
  /** How many more can be pre-ordered; null or absent = no limit. */
  preorder_remaining?: number | null;
}

export type SaleKind = "normal" | "preorder" | "preorder-full" | "sold-out";

/**
 * How a product is for sale right now. A pre-order product that still has room to pre-order is "preorder"; one whose limit has been reached is
 * "preorder-full" (not orderable: its pre-orders have ended); anything else follows its stock.
 */
export function saleKind(product: PreorderFields & { stock_quantity: number }): SaleKind {
  if (product.is_preorder === true) {
    return product.preorder_remaining === 0 ? "preorder-full" : "preorder";
  }

  return product.stock_quantity > 0 ? "normal" : "sold-out";
}

/**
 * How a product is for sale for the option the visitor has chosen (or for the product itself when it has none). An option is a pre-order when the API says
 * so (the product is a pre-order and the option has no stock either); an older API that does not say counts the option's own stock.
 */
export function saleKindFor(
  product: PreorderFields & { stock_quantity: number },
  variant?: { stock_quantity: number; is_preorder?: boolean } | null,
): SaleKind {
  const stock = variant ? variant.stock_quantity : product.stock_quantity;
  const pre = product.is_preorder === true && stock <= 0 && (variant ? variant.is_preorder !== false : true);

  return saleKind({ ...product, is_preorder: pre, stock_quantity: stock });
}

/** Whether a customer can order it: in stock, or a pre-order with room left. */
export function canOrder(product: PreorderFields & { stock_quantity: number }): boolean {
  const kind = saleKind(product);

  return kind === "normal" || kind === "preorder";
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** A day written as 2026-12-15 (no time zone: it is a calendar day), or null when it is not one. */
export function parseDay(value: string | null | undefined): { year: number; month: number; day: number } | null {
  const match = DATE.exec((value ?? "").trim());
  if (!match) return null;

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const real = new Date(Date.UTC(year, month - 1, day));

  return real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day ? { year, month, day } : null;
}

/** The expected date as a calendar day, but only while it is still ahead (today counts): a date that has passed is no longer worth showing as "expected". */
export function expectedDay(value: string | null | undefined, today: Date = new Date()): { year: number; month: number; day: number } | null {
  const day = parseDay(value);
  if (!day) return null;

  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());

  return Date.UTC(day.year, day.month - 1, day.day) >= now ? day : null;
}

/** "Expected around 15 Dec" (a card) or "Expected around 15 December 2026" (the page), or null when there is no date to give. */
export function expectedText(value: string | null | undefined, style: "short" | "long" = "long", today: Date = new Date()): string | null {
  const day = expectedDay(value, today);
  if (!day) return null;

  const month = MONTHS[day.month - 1];

  return style === "short" ? `Expected around ${day.day} ${month.slice(0, 3)}` : `Expected around ${day.day} ${month} ${day.year}`;
}

/** "Only 3 left to pre-order" when a limit is set and low (and not yet reached), else null. */
export function leftText(remaining: number | null | undefined): string | null {
  if (typeof remaining !== "number" || remaining <= 0 || remaining > PREORDER_LOW_AT) return null;

  return `Only ${remaining} left to pre-order`;
}

/** schema.org availability for an offer: PreOrder while it can be pre-ordered, else by stock. */
export function offerAvailability(product: PreorderFields & { stock_quantity: number }): string {
  const kind = saleKind(product);
  if (kind === "preorder") return "https://schema.org/PreOrder";

  return kind === "normal" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
}

/** When it can be bought from, as an ISO date for `availabilityStarts`, only for a pre-order with a date that is still ahead. */
export function availabilityStarts(product: PreorderFields, today: Date = new Date()): string | null {
  if (product.is_preorder !== true || !expectedDay(product.preorder_expected_date, today)) return null;

  return `${product.preorder_expected_date!.trim()}T00:00:00+06:00`;
}

export interface PreorderLine {
  preorder?: boolean;
}

export type CartKind = "empty" | "regular" | "preorder" | "mixed";

/** What a cart holds: only ready-to-ship items, only pre-orders, or both (which cannot be checked out together). */
export function cartKind(lines: readonly PreorderLine[]): CartKind {
  if (lines.length === 0) return "empty";

  const pre = lines.filter((line) => line.preorder === true).length;

  return pre === 0 ? "regular" : pre === lines.length ? "preorder" : "mixed";
}

export type CheckoutScope = "all" | "preorder" | "regular";

/** The lines to check out: everything, or (for a mixed cart) one kind at a time. */
export function linesFor<T extends PreorderLine>(lines: readonly T[], scope: CheckoutScope): T[] {
  if (scope === "preorder") return lines.filter((line) => line.preorder === true);
  if (scope === "regular") return lines.filter((line) => line.preorder !== true);

  return [...lines];
}

/** The payment ways open for this checkout: a pre-order is cash on delivery only, whatever else the shop offers. */
export function paymentWaysFor<T extends string>(ways: readonly T[], lines: readonly PreorderLine[], cod: T): T[] {
  return lines.some((line) => line.preorder === true) ? ways.filter((way) => way === cod) : [...ways];
}
