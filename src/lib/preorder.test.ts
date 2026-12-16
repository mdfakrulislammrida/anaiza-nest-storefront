// Run with `npm test` (Node's built-in test runner; no extra dependency).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { cardTag } from "./cardTag.ts";
import {
  MIXED_CART_MESSAGE,
  PREORDER_NOTE,
  availabilityStarts,
  canOrder,
  cartKind,
  expectedDay,
  expectedText,
  leftText,
  linesFor,
  offerAvailability,
  parseDay,
  paymentWaysFor,
  saleKind,
  saleKindFor,
} from "./preorder.ts";

const source = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const TODAY = new Date(2026, 10, 24); // 24 November 2026, local

const pre = { stock_quantity: 0, is_preorder: true, preorder_expected_date: "2026-12-15", preorder_remaining: null };
const normal = { stock_quantity: 5 };
const soldOut = { stock_quantity: 0 };

describe("how a product is for sale", () => {
  it("is a pre-order while the API says so and there is room, full when the limit is reached, else by stock", () => {
    assert.equal(saleKind(pre), "preorder");
    assert.equal(saleKind({ ...pre, preorder_remaining: 3 }), "preorder");
    assert.equal(saleKind({ ...pre, preorder_remaining: 0 }), "preorder-full");
    assert.equal(saleKind(normal), "normal");
    assert.equal(saleKind(soldOut), "sold-out");
    assert.equal(saleKind({ stock_quantity: 0, is_preorder: false }), "sold-out");
  });

  it("can be ordered when in stock or a pre-order with room, never when sold out or full", () => {
    assert.equal(canOrder(normal), true);
    assert.equal(canOrder(pre), true);
    assert.equal(canOrder({ ...pre, preorder_remaining: 0 }), false);
    assert.equal(canOrder(soldOut), false);
  });

  it("follows the chosen option: an option with stock is a normal piece, one without is still a pre-order, and an older API's missing flag counts the stock", () => {
    assert.equal(saleKindFor(pre, { stock_quantity: 4, is_preorder: false }), "normal");
    assert.equal(saleKindFor(pre, { stock_quantity: 0, is_preorder: true }), "preorder");
    assert.equal(saleKindFor(pre, { stock_quantity: 0 }), "preorder");
    assert.equal(saleKindFor(pre, { stock_quantity: 4 }), "normal");
    assert.equal(saleKindFor(normal, { stock_quantity: 0 }), "sold-out");
    assert.equal(saleKindFor(pre, null), "preorder");
  });

  it("is unchanged for a product from an API that does not know pre-orders", () => {
    assert.equal(saleKind({ stock_quantity: 3 }), "normal");
    assert.equal(saleKind({ stock_quantity: 0 }), "sold-out");
  });
});

describe("the expected date: around, never promised", () => {
  it("reads a calendar day and refuses anything else", () => {
    assert.deepEqual(parseDay("2026-12-15"), { year: 2026, month: 12, day: 15 });
    for (const bad of ["", null, undefined, "15/12/2026", "2026-13-01", "2026-02-30", "soon"]) assert.equal(parseDay(bad as string), null, String(bad));
  });

  it("writes it as 'Expected around 15 Dec' on a card and '15 December 2026' on the page", () => {
    assert.equal(expectedText("2026-12-15", "short", TODAY), "Expected around 15 Dec");
    assert.equal(expectedText("2026-12-15", "long", TODAY), "Expected around 15 December 2026");
    assert.equal(expectedText("2026-11-24", "short", TODAY), "Expected around 24 Nov", "today still counts");
  });

  it("says nothing for a date that has passed, or one that is missing or wrong: no stale promise", () => {
    assert.equal(expectedText("2026-11-23", "long", TODAY), null);
    assert.equal(expectedText(null, "long", TODAY), null);
    assert.equal(expectedText("garbage", "short", TODAY), null);
    assert.equal(expectedDay("2020-01-01", TODAY), null);
  });
});

describe("what is left to pre-order", () => {
  it("says 'Only N left to pre-order' for a low limit that is not yet reached", () => {
    assert.equal(leftText(3), "Only 3 left to pre-order");
    assert.equal(leftText(1), "Only 1 left to pre-order");
    assert.equal(leftText(5), "Only 5 left to pre-order");
  });

  it("says nothing for no limit, a roomy limit, or none left", () => {
    for (const none of [null, undefined, 0, 6, 100]) assert.equal(leftText(none as number), null, String(none));
  });
});

describe("search engines and feeds", () => {
  it("says PreOrder for a pre-order and the usual for anything else", () => {
    assert.equal(offerAvailability(pre), "https://schema.org/PreOrder");
    assert.equal(offerAvailability({ ...pre, preorder_remaining: 0 }), "https://schema.org/OutOfStock");
    assert.equal(offerAvailability(normal), "https://schema.org/InStock");
    assert.equal(offerAvailability(soldOut), "https://schema.org/OutOfStock");
  });

  it("gives availabilityStarts only for a pre-order whose date is still ahead", () => {
    assert.equal(availabilityStarts(pre, TODAY), "2026-12-15T00:00:00+06:00");
    assert.equal(availabilityStarts({ ...pre, preorder_expected_date: "2026-01-01" }, TODAY), null);
    assert.equal(availabilityStarts({ ...pre, preorder_expected_date: null }, TODAY), null);
    assert.equal(availabilityStarts({ is_preorder: false, preorder_expected_date: "2026-12-15" }, TODAY), null);
  });

  it("is written into the structured data of the product page and its lists", () => {
    const jsonld = source("./jsonld.ts");

    assert.match(jsonld, /availabilityFields\(product, variant\)/);
    assert.match(jsonld, /https:\/\/schema\.org\/PreOrder/);
    assert.match(jsonld, /availabilityStarts: starts/);
    assert.doesNotMatch(jsonld, /offerAvailability\(product\.stock_quantity\)|offerAvailability\(variant\.stock_quantity\)/, "no offer reads stock alone any more");
  });
});

describe("the card's tag", () => {
  const base = { is_new: true, labels: [{ name: "Gift" }] };

  it("says Pre-order first of all, and Sold out when its pre-orders have ended", () => {
    assert.deepEqual(cardTag({ ...base, ...pre }, true), { kind: "preorder", text: "Pre-order" });
    assert.deepEqual(cardTag({ ...base, ...pre, preorder_remaining: 0 }, false), { kind: "sold-out", text: "Sold out" });
  });

  it("leaves every other product's tag as it was", () => {
    assert.deepEqual(cardTag({ ...base, stock_quantity: 0 }, false), { kind: "sold-out", text: "Sold out" });
    assert.deepEqual(cardTag({ ...base, stock_quantity: 5 }, true), { kind: "sale", text: "Special price" });
    assert.deepEqual(cardTag({ ...base, stock_quantity: 5 }, false), { kind: "label", text: "Gift" });
    assert.deepEqual(cardTag({ is_new: true, stock_quantity: 5 }, false), { kind: "new", text: "New" });
  });
});

describe("the cart: kinds are never mixed in one checkout", () => {
  const a = { preorder: true };
  const b = {};

  it("knows what it holds", () => {
    assert.equal(cartKind([]), "empty");
    assert.equal(cartKind([b, b]), "regular");
    assert.equal(cartKind([a, a]), "preorder");
    assert.equal(cartKind([a, b]), "mixed");
  });

  it("checks out one kind at a time", () => {
    const lines = [{ id: 1, preorder: true }, { id: 2 }, { id: 3, preorder: true }];
    assert.deepEqual(linesFor(lines, "preorder").map((line) => line.id), [1, 3]);
    assert.deepEqual(linesFor(lines, "regular").map((line) => line.id), [2]);
    assert.deepEqual(linesFor(lines, "all").map((line) => line.id), [1, 2, 3]);
  });

  it("offers only cash on delivery for a pre-order, and everything for an ordinary cart", () => {
    const ways = ["cod", "bkash", "nagad", "rocket"] as const;
    assert.deepEqual(paymentWaysFor(ways, [a], "cod"), ["cod"]);
    assert.deepEqual(paymentWaysFor(ways, [b], "cod"), ["cod", "bkash", "nagad", "rocket"]);
    assert.deepEqual(paymentWaysFor(["bkash"] as const, [a], "cod" as never), [], "no cash on delivery offered: no way to pre-order");
  });

  it("says the same words as the server when the two kinds are mixed", () => {
    const php = readFileSync(fileURLToPath(new URL("../../../anaiza-nest-api/app/Support/Preorder.php", import.meta.url)), "utf8");

    assert.ok(php.includes(MIXED_CART_MESSAGE), "the storefront's sentence is the API's sentence");
  });
});

describe("the words", () => {
  it("keeps the note plain: cash on delivery, no advance, a call or message, and no date promised", () => {
    assert.equal(PREORDER_NOTE, "Pay cash on delivery when it arrives. No advance needed. We will call or message you when it is ready.");
    assert.doesNotMatch(PREORDER_NOTE, /guarantee|hurry|last chance|limited time/i);
  });

  it("says nothing about the shop's history or its former owners", () => {
    for (const path of ["./preorder.ts", "../components/MixedCartNotice.tsx", "../components/OrderPreorderNote.tsx", "../app/pre-orders/page.tsx"]) {
      assert.doesNotMatch(source(path), /since\s+20(?:03)|\bfast[\s-]?signs/i, path);
    }
  });
});

describe("in the pages", () => {
  it("puts a Pre-order action on the card in place of the cart button, and the date and limit under the price", () => {
    const card = source("../components/ProductCard.tsx");

    assert.match(card, /cta === "cart" && preorder/);
    assert.match(card, /\r?\n\s+Pre-order\r?\n\s+<\/a>/);
    assert.match(card, /expectedText\(product\.preorder_expected_date, "short"\)/);
    assert.match(card, /leftText\(product\.preorder_remaining\)/);
    assert.match(card, /\{preorder \? "Pre-order now" : "Order now"\}/);
  });

  it("puts one 'Pre-order now' button on the product page in place of Add to cart and Order now, and sends the visitor to a checkout of pre-orders alone", () => {
    const form = source("../components/AddToCartForm.tsx");

    assert.match(form, /Pre-order now/);
    assert.match(form, /if \(preorder\) setCheckoutScope\("preorder"\);/);
    assert.match(form, /preorder: true, preorder_expected_date: product\.preorder_expected_date/);
    assert.match(form, /disabled=\{!canBuy \|\| !codOn\}/);
  });

  it("shows the date, the limit message and the note on the product page in the held-back group, so none is seen stale", () => {
    const detail = source("../components/ProductDetail.tsx");

    assert.match(detail, /expectedText\(product\.preorder_expected_date\)/);
    assert.match(detail, /leftText\(product\.preorder_remaining\)/);
    assert.match(detail, /PREORDER_NOTE/);
    assert.match(detail, /Pre-orders are paid in cash on delivery\./);
  });

  it("checks out a pre-order by itself and in cash on delivery only, and removes only what was ordered", () => {
    const checkout = source("../components/CheckoutForm.tsx");

    assert.match(checkout, /checkoutItems: items/);
    assert.match(checkout, /hasPreorder \? open\.filter\(\(method\) => method\.value === "cod"\) : open/);
    assert.match(checkout, /cart\.cartKind === "mixed" && items\.length === 0/);
    assert.match(checkout, /cart\.completeCheckout\(\);/);
    assert.doesNotMatch(checkout, /clearCart\(\)/);
  });

  it("labels pre-order lines in the cart and the drawer, and offers one kind at a time", () => {
    for (const path of ["../components/CartLineItem.tsx", "../components/CartDrawer.tsx"]) assert.match(source(path), /Pre-order\{expectedText\(item\.preorderDate, "short"\)/, path);
    assert.match(source("../components/MixedCartNotice.tsx"), /Check out the ready-to-ship items/);
    assert.match(source("../components/MixedCartNotice.tsx"), /Check out the pre-orders/);
    assert.match(source("../app/cart/page.tsx"), /cartKind === "mixed" \?/);
  });

  it("says on the confirmation and tracking pages that it is a pre-order, with the date it was given", () => {
    assert.match(source("../app/order-confirmation/page.tsx"), /<OrderPreorderNote order=\{order\} \/>/);
    assert.match(source("../app/track-order/page.tsx"), /<OrderPreorderNote order=\{order\} \/>/);
    assert.match(source("../components/OrderPreorderNote.tsx"), /if \(order\.is_preorder !== true\) return null;/);
  });

  it("has a Pre-orders row on the home page that is not there when empty, a /pre-orders page, a menu entry, a shop chip and a sitemap entry", () => {
    assert.match(source("../components/HomeClient.tsx"), /products=\{catalog\.preorders \?\? \[\]\}/);
    assert.match(source("../components/ProductSection.tsx"), /if \(products\.length === 0\) return null;/);
    assert.match(source("../app/pre-orders/page.tsx"), /fixedParams=\{\{ preorder: true \}\}/);
    assert.match(source("../components/Header.tsx"), /label: "Pre-orders", url: "\/pre-orders"/);
    assert.match(source("../app/shop/page.tsx"), /preorderCount > 0 &&/);
    assert.match(source("../app/sitemap.ts"), /hasPreorders \? \["\/pre-orders"\]/);
    assert.match(source("./api.ts"), /if \(params\.preorder\) query\.set\("preorder", "1"\);/);
  });

  it("flags a pre-order in the item data of the events, and leaves every other item exactly as it was", () => {
    const tracking = source("./tracking.ts");

    assert.match(tracking, /\.\.\.\(preorder \? \{ preorder: true \} : \{\}\)/);
    assert.match(tracking, /product\.is_preorder === true/);
    assert.match(tracking, /item\.preorder === true/);
    assert.match(tracking, /order\.is_preorder === true/);
  });
});
