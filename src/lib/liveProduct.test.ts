// Run with `npm test` (Node's built-in test runner; no extra dependency).
//
// The product page is built from the API at build time; what a visitor sees and buys is the LIVE product (see docs/product-price-freshness.md). These tests keep
// the rules that make that true: the variant is always read from the current product, the price shown is the variant's own (else the product's) and is never
// rounded or invented, the wait has an end, and the cart, the event and the order use that price.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { LIVE_WAIT_MS, buyState, loadWithRetry, resolveVariant, shownPrice, viewItemProduct } from "./liveProduct.ts";

const source = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

type Variant = { id: number; price: number | null; sale_price: number | null; effective_price: number; stock_quantity: number };
const variant = (id: number, price: number | null, sale: number | null = null, stock = 5): Variant => ({ id, price, sale_price: sale, effective_price: sale ?? price ?? 0, stock_quantity: stock });

// The page as it was BUILT (the Round variant at 1,230) and the product as the API says NOW (everything at 1,430): the owner's case.
const built = { price: 1430, sale_price: null as number | null, effective_price: 1430, variants: [variant(3, 1230), variant(4, 1430)] };
const live = { price: 1430, sale_price: null as number | null, effective_price: 1430, variants: [variant(3, 1430), variant(4, 1430)] };

describe("the variant is read from the current product, never kept from an earlier one", () => {
  it("opens on the first variant of whatever product the page holds, so first render and later renders agree", () => {
    assert.equal(resolveVariant(built.variants, null)?.id, 3);
    assert.equal(resolveVariant(live.variants, null)?.id, 3);
  });

  it("shows the LIVE price for the first variant once the page holds the live product (the owner's stale ৳1,230)", () => {
    // before: the first variant object was kept from the built page and its own price (1,230) was shown while the page held the live product
    assert.equal(shownPrice(built, resolveVariant(built.variants, null)).current, 1230);
    // now: the same choice (none made, so the first), resolved from the live product
    assert.equal(shownPrice(live, resolveVariant(live.variants, null)).current, 1430);
  });

  it("keeps the visitor's choice by id across a refresh, and takes that variant's price from the live product", () => {
    const chosen = 4;
    assert.equal(resolveVariant(live.variants, chosen)?.id, 4);
    const refreshed = { ...live, variants: [variant(3, 1500), variant(4, 1600)] };
    assert.equal(shownPrice(refreshed, resolveVariant(refreshed.variants, chosen)).current, 1600);
  });

  it("switching back and forth always shows the variant's own price", () => {
    const product = { price: 1555, sale_price: null, variants: [variant(3, 1555), variant(4, 1600)] };
    const seen = [null, 4, 3, 4, 3].map((id) => shownPrice(product, resolveVariant(product.variants, id)).current);
    assert.deepEqual(seen, [1555, 1600, 1555, 1600, 1555]);
  });

  it("falls back to the first variant when the chosen one is gone, and to none when there are none", () => {
    assert.equal(resolveVariant(live.variants, 99)?.id, 3);
    assert.equal(resolveVariant([], null), null);
    assert.equal(resolveVariant(undefined, 3), null);
    assert.equal(resolveVariant(null, null), null);
  });
});

describe("the price shown", () => {
  it("is the variant's own price when it has one, else the product's", () => {
    assert.equal(shownPrice({ price: 1430, sale_price: null }, variant(1, 1800)).current, 1800);
    assert.equal(shownPrice({ price: 1430, sale_price: null }, variant(1, null)).current, 1430);
    assert.equal(shownPrice({ price: 1430, sale_price: null }, null).current, 1430);
  });

  it("is the sale price with the regular one beside it, for a product and for a variant", () => {
    const product = shownPrice({ price: 1555, sale_price: 1200 }, null);
    assert.deepEqual([product.current, product.old, product.onSale], [1200, 1555, true]);
    const own = shownPrice({ price: 999, sale_price: null }, variant(1, 1555, 1200));
    assert.deepEqual([own.current, own.old, own.onSale], [1200, 1555, true]);
  });

  it("is never a sale at 0 or above the price, and a price is never rounded or invented", () => {
    assert.equal(shownPrice({ price: 1430, sale_price: 0 }, null).onSale, false);
    assert.equal(shownPrice({ price: 1430, sale_price: 1430 }, null).onSale, false);
    assert.equal(shownPrice({ price: 1430, sale_price: 2000 }, null).current, 1430);
    assert.equal(shownPrice({ price: 1431, sale_price: null }, null).current, 1431);
  });

  it("is the same for a product without variants", () => {
    const plain = { price: 1555, sale_price: null as number | null, effective_price: 1555, variants: [] as Variant[] };
    assert.equal(shownPrice(plain, resolveVariant(plain.variants, null)).current, 1555);
  });
});

describe("the event carries the price the page shows", () => {
  it("is the price of the variant the page opens on (the same as its item id)", () => {
    assert.equal(viewItemProduct(live).effective_price, 1430);
    assert.equal(viewItemProduct({ ...live, variants: [variant(3, 1800), variant(4, 1430)] }).effective_price, 1800);
  });

  it("follows a sale, and a product without variants", () => {
    assert.equal(viewItemProduct({ price: 1555, sale_price: 1200, effective_price: 1200, variants: [variant(3, 1555, 1200)] }).effective_price, 1200);
    assert.equal(viewItemProduct({ price: 1555, sale_price: null, effective_price: 1555, variants: [] }).effective_price, 1555);
  });

  it("leaves everything else as it is", () => {
    const product = { ...live, id: 7, name: "Ashtray" };
    const tracked = viewItemProduct(product);
    assert.equal(tracked.id, 7);
    assert.equal(tracked.name, "Ashtray");
    assert.deepEqual(tracked.variants, product.variants);
  });
});

describe("loading the live product", () => {
  const noWait = async () => {};

  it("returns the first answer", async () => {
    let calls = 0;
    const product = await loadWithRetry(async () => { calls += 1; return live; }, { sleep: noWait });
    assert.equal(product, live);
    assert.equal(calls, 1);
  });

  it("tries once more after a short pause when the first try fails", async () => {
    let calls = 0;
    const pauses: number[] = [];
    const product = await loadWithRetry(
      async () => { calls += 1; if (calls === 1) throw new Error("dropped"); return live; },
      { sleep: async (ms) => { pauses.push(ms); } },
    );
    assert.equal(product, live);
    assert.equal(calls, 2);
    assert.deepEqual(pauses, [800]);
  });

  it("gives up after its tries with the last error, and does not wait after the last one", async () => {
    let calls = 0;
    const pauses: number[] = [];
    await assert.rejects(
      loadWithRetry(async () => { calls += 1; throw new Error(`down ${calls}`); }, { sleep: async (ms) => { pauses.push(ms); } }),
      /down 2/,
    );
    assert.equal(calls, 2);
    assert.deepEqual(pauses, [800]);
  });

  it("has a wait that ends: three seconds at most before the built values are shown", () => {
    assert.equal(LIVE_WAIT_MS, 3000);
  });
});

describe("buying", () => {
  it("is not possible while the live product is still on its way, and is not shown as sold out then", () => {
    assert.deepEqual(buyState(5, true), { inStock: true, canBuy: false });
    assert.deepEqual(buyState(0, true), { inStock: true, canBuy: false });
  });

  it("follows the stock once it is known", () => {
    assert.deepEqual(buyState(5, false), { inStock: true, canBuy: true });
    assert.deepEqual(buyState(0, false), { inStock: false, canBuy: false });
  });
});

describe("in the page: the live product is what is shown, tracked and added to the cart", () => {
  it("keeps only the chosen variant's id in the page, never the variant from the built product", () => {
    const detail = source("../components/ProductDetail.tsx");

    assert.match(detail, /useState<number \| null>\(null\)/);
    assert.match(detail, /resolveVariant\(product\.variants, selectedVariantId\)/);
    assert.doesNotMatch(detail, /useState<ProductVariant/);
    assert.doesNotMatch(detail, /product\.variants\?\.\[0\]/);
  });

  it("hides the price, the stock words and the SKU (keeping their room) while pending, and shows them as built without JavaScript", () => {
    const detail = source("../components/ProductDetail.tsx");

    // price, struck price, stock words and SKU, and (for a pre-order) the date, the limit and the note
    assert.equal((detail.match(/pending \? "invisible" : ""/g) ?? []).length, 5);
    assert.match(detail, /\[data-live-pending\]\{visibility:visible!important\}/);
    assert.match(detail, /<noscript>/);
  });

  it("fetches the live product after load with no stored answer, and retries once", () => {
    const client = source("../components/ProductDetailClient.tsx");
    const api = source("./api.ts");

    assert.match(client, /loadWithRetry\(\(\) => getProductLive\(initialProduct\.slug\)\)/);
    assert.match(api, /export async function getProductLive[\s\S]*\{ cache: "no-store" \}/);
    assert.match(client, /LIVE_WAIT_MS/);
  });

  it("tracks view_item once, when the price is known, with the price the page shows", () => {
    const client = source("../components/ProductDetailClient.tsx");

    assert.match(client, /if \(phase === "pending" \|\| viewed\.current === initialProduct\.slug\) return;/);
    assert.match(client, /trackViewItem\(viewItemProduct\(product\)\)/);
    assert.doesNotMatch(client, /trackViewItem\(initialProduct\)/);
    assert.match(source("../app/product/page.tsx"), /trackViewItem\(viewItemProduct\(fetched\)\)/);
  });

  it("puts the price the page shows in the cart line and the add_to_cart event, and adds nothing while pending", () => {
    const form = source("../components/AddToCartForm.tsx");

    assert.match(form, /effective_price: unitPrice,/);
    assert.match(form, /const view = shownPrice\(product, selectedVariant\);/);
    assert.equal((form.match(/if \(!canBuy\) return;/g) ?? []).length, 2, "Add to cart and Order now");
    assert.doesNotMatch(form, /selectedVariant\?\.effective_price \?\? product\.effective_price/);
  });

  it("leaves the order's price to the server: a line carries only the product, the variant and the quantity", () => {
    const types = source("./types.ts");
    const item = types.match(/export interface OrderItemPayload \{([^}]*)\}/)?.[1] ?? "";

    assert.deepEqual(item.match(/\b[a-z_]+\??:/g)?.map((key) => key.replace(/[?:]/g, "")), ["product_id", "quantity", "variant_id"]);
    assert.doesNotMatch(item, /price/);

    const checkout = source("../components/CheckoutForm.tsx");
    assert.match(checkout, /items: items\.map\(\(item\) => \(\{\s*product_id: item\.productId,\s*quantity: item\.quantity,\s*variant_id: item\.variantId,\s*\}\)\)/);
  });
});
