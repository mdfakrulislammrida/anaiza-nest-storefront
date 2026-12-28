import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MAX_REMEMBERED, eventKey, isPlainSearch, rememberEvent, searchEvent, type ShopEvent } from "./shopCounts.ts";

const view: ShopEvent = { type: "product_view", product_id: 7 };

describe("what is counted", () => {
  it("counts each thing once a visit, and tells views, carts and searches apart", () => {
    let counted: string[] = [];
    for (const event of [view, { type: "add_to_cart", product_id: 7 }, { type: "product_view", product_id: 8 }, { type: "search", term: "mug", results: 0 }] as ShopEvent[]) {
      const next = rememberEvent(counted, event);
      assert.notEqual(next, null);
      counted = next as string[];
    }

    assert.deepEqual(counted, ["v:7", "c:7", "v:8", "s:mug"]);
    assert.equal(rememberEvent(counted, view), null);
    // The same search with another number of results is still the same search.
    assert.equal(rememberEvent(counted, { type: "search", term: "mug", results: 3 }), null);
  });

  it("never lets the list grow without end", () => {
    const full = Array.from({ length: MAX_REMEMBERED }, (_, n) => `v:${n + 100}`);
    const next = rememberEvent(full, view) as string[];

    assert.equal(next.length, MAX_REMEMBERED);
    assert.equal(next.at(-1), eventKey(view));
  });
});

describe("searches", () => {
  it("are tidied before they are sent", () => {
    assert.deepEqual(searchEvent("  Tea   SET ", 12), { type: "search", term: "tea set", results: 12 });
    assert.equal((searchEvent("ab".repeat(90), 1) as { term: string }).term.length, 80);
  });

  it("are not counted when empty, when they may be someone's own detail, or without a number of results", () => {
    for (const term of ["", "   ", null, undefined, "me@example.com", "01712 345-678"]) assert.equal(searchEvent(term, 0), null);
    assert.equal(searchEvent("tea", Number.NaN), null);
    assert.equal(searchEvent("tea", -1), null);
  });

  it("count only on the plain shop list, where nothing found means the shop has nothing", () => {
    const plain = { search: "mug", page: 1, fixed: false };

    assert.equal(isPlainSearch(plain), true);
    for (const more of [{ search: undefined }, { tag: "gift" }, { minPrice: 500 }, { maxPrice: 900 }, { page: 2 }, { fixed: true }]) {
      assert.equal(isPlainSearch({ ...plain, ...more }), false, JSON.stringify(more));
    }
  });
});

describe("how it is sent", () => {
  it("carries the event only, does not wait and does not fail loudly", () => {
    const api = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
    const sender = api.slice(api.indexOf("export async function sendShopEvent"), api.indexOf("export async function lookupOrder"));

    assert.match(sender, /\/shop-events/);
    assert.match(sender, /keepalive: true/);
    assert.match(sender, /credentials: "omit"/);
    assert.match(sender, /JSON\.stringify\(event\)/);
    assert.match(sender, /catch/);
  });
});
