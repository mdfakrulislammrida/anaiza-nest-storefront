// Run with `npm test` (Node's built-in test runner; no extra dependency).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { articleInlineCardHtml } from "./articleCardHtml.ts";
import {
  ARTICLE_PRODUCT_CAP,
  MIN_BLOCKS_BETWEEN_CARDS,
  extractProductSlugs,
  insertInlineCards,
  isShoppable,
  planInlineCards,
  productSlugFromHref,
  resolveCard,
  splitBlocks,
  visibleCards,
  type CardSources,
} from "./articleProducts.ts";

const HOST = "anaizanest.com";
const source = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

describe("the product a link points to", () => {
  it("reads the slug from every shape of link to a product page", () => {
    for (const href of [
      "/product/tea-jar",
      "/product/tea-jar/",
      "/product/tea-jar?utm_source=blog",
      "/product/tea-jar#reviews",
      "https://anaizanest.com/product/tea-jar",
      "https://www.anaizanest.com/product/tea-jar/",
      "http://anaizanest.com/product/tea-jar?x=1#y",
      "//anaizanest.com/product/tea-jar",
      "/product?slug=tea-jar",
      "  /product/Tea-Jar  ",
    ]) {
      assert.equal(productSlugFromHref(href, HOST), "tea-jar", href);
    }
  });

  it("is null for anything else: other pages, other sites, anchors, mail, an empty or odd slug", () => {
    for (const href of [
      "/shop",
      "/category/tea-sets",
      "/products/tea-jar",
      "/product",
      "/product/",
      "/product/a/b",
      "#product/tea-jar",
      "https://example.com/product/tea-jar",
      "https://anaizanest.com.evil.test/product/tea-jar",
      "mailto:hello@anaizanest.com",
      "javascript:alert(1)",
      "/product/bad slug!",
      "",
      null,
      undefined,
    ]) {
      assert.equal(productSlugFromHref(href as string, HOST), null, String(href));
    }
  });

  it("does not take an absolute link without knowing the shop's own address", () => {
    assert.equal(productSlugFromHref("https://anaizanest.com/product/tea-jar"), null);
    assert.equal(productSlugFromHref("/product/tea-jar"), "tea-jar");
  });
});

describe("the products an article links to", () => {
  it("are each once, in the order they first appear", () => {
    const html = `<p><a href="/product/b">B</a> then <a href="/product/a">A</a> then <a href="https://anaizanest.com/product/b/">B again</a>.</p><p><a href="/product/c?x=1">C</a></p>`;
    assert.deepEqual(extractProductSlugs(html, HOST), ["b", "a", "c"]);
  });

  it("leave out links that are not to a product, and anchors", () => {
    const html = `<p><a href="/shop">shop</a> <a href="#top">top</a> <a href="https://example.com/product/x">x</a> <a href="/product/real">real</a> <a>no href</a></p>`;
    assert.deepEqual(extractProductSlugs(html, HOST), ["real"]);
  });

  it("are at most eight", () => {
    const html = Array.from({ length: 12 }, (_, n) => `<p><a href="/product/p${n}">P${n}</a></p>`).join("");
    const slugs = extractProductSlugs(html, HOST);
    assert.equal(ARTICLE_PRODUCT_CAP, 8);
    assert.deepEqual(slugs, Array.from({ length: 8 }, (_, n) => `p${n}`));
    assert.equal(extractProductSlugs(html, HOST, 3).length, 3);
  });

  it("ignore links inside the shop blocks themselves (the section and the cards in the text)", () => {
    const html = `<p><a href="/product/own">own</a></p><aside data-shop-this-article><a href="/product/inside">inside</a><div><a href="/product/deeper">deeper</a></div></aside><p><a href="/product/after">after</a></p>`;
    assert.deepEqual(extractProductSlugs(html, HOST), ["own", "after"]);
  });

  it("are none for an article with no text or no product links", () => {
    assert.deepEqual(extractProductSlugs(null, HOST), []);
    assert.deepEqual(extractProductSlugs("", HOST), []);
    assert.deepEqual(extractProductSlugs("<p>Only <a href='/blog'>words</a>.</p>", HOST), []);
  });

  it("read single-quoted and entity-written addresses", () => {
    assert.deepEqual(extractProductSlugs(`<a href='/product/q'>q</a><a href="/product?slug=r&amp;x=1">r</a>`, HOST), ["q", "r"]);
  });
});

type P = { id: number; name: string; price: number; sale_price: number | null; is_active?: boolean; stock_quantity: number };
const product = (id: number, over: Partial<P> = {}): P => ({ id, name: `Product ${id}`, price: 1000 + id, sale_price: null, is_active: true, stock_quantity: 5, ...over });
const sources = (over: Partial<CardSources<P>> = {}): CardSources<P> => ({ baked: {}, live: {}, failed: {}, settled: false, ...over });

describe("which cards are shown", () => {
  it("only products that are active and in stock", () => {
    assert.equal(isShoppable(product(1)), true);
    assert.equal(isShoppable(product(1, { is_active: false })), false);
    assert.equal(isShoppable(product(1, { stock_quantity: 0 })), false);
    assert.equal(isShoppable(product(1, { stock_quantity: -2 })), false);
    assert.equal(isShoppable(null), false);
    assert.equal(isShoppable(undefined), false);
  });

  it("skip, as built, a product that is inactive, out of stock or unknown, and keep the order of the article", () => {
    const baked = { a: product(1), b: product(2, { is_active: false }), c: product(3, { stock_quantity: 0 }), d: product(4) };
    const cards = visibleCards(["a", "b", "c", "unknown", "d"], sources({ baked }));
    assert.deepEqual(cards.map((card) => card.slug), ["a", "d"]);
  });

  it("show at most eight", () => {
    const baked = Object.fromEntries(Array.from({ length: 12 }, (_, n) => [`p${n}`, product(n)]));
    assert.equal(visibleCards(Object.keys(baked), sources({ baked })).length, 8);
  });

  it("are none, so no section, when nothing is left", () => {
    assert.deepEqual(visibleCards(["a", "b"], sources({ baked: { a: product(1, { stock_quantity: 0 }) } })), []);
    assert.deepEqual(visibleCards([], sources()), []);
  });

  it("hold the price back until the live one is in, then show it", () => {
    const baked = { a: product(1, { price: 1000 }) };
    const before = resolveCard("a", sources({ baked }));
    assert.deepEqual([before.show, before.priceReady, before.product?.price], [true, false, 1000]);

    const after = resolveCard("a", sources({ baked, live: { a: product(1, { price: 1555 }) } }));
    assert.deepEqual([after.show, after.priceReady, after.product?.price], [true, true, 1555], "the live price replaces the built one");
  });

  it("show a sale price from the live answer", () => {
    const state = resolveCard("a", sources({ baked: { a: product(1) }, live: { a: product(1, { price: 2000, sale_price: 1500 }) } }));
    assert.deepEqual([state.product?.price, state.product?.sale_price], [2000, 1500]);
  });

  it("remove a card the live answer says is gone, off or sold out, and remove the section when none remain", () => {
    const baked = { a: product(1), b: product(2), c: product(3) };
    const live = { a: null, b: product(2, { stock_quantity: 0 }), c: product(3, { is_active: false }) };
    assert.equal(resolveCard("a", sources({ baked, live })).show, false);
    assert.equal(resolveCard("b", sources({ baked, live })).show, false);
    assert.equal(resolveCard("c", sources({ baked, live })).show, false);
    assert.deepEqual(visibleCards(["a", "b", "c"], sources({ baked, live })), []);
  });

  it("add a card for a product that was not on sale when built but is now", () => {
    const state = resolveCard("a", sources({ baked: { a: product(1, { stock_quantity: 0 }) }, live: { a: product(1, { stock_quantity: 3 }) } }));
    assert.equal(state.show, true);
  });

  it("fall back to the built cards, with their built prices, when the API cannot be reached or the wait is over", () => {
    const baked = { a: product(1, { price: 1000 }), b: product(2, { price: 2000 }) };
    const failed = resolveCard("a", sources({ baked, failed: { a: true } }));
    assert.deepEqual([failed.show, failed.priceReady, failed.product?.price], [true, true, 1000]);
    const late = resolveCard("b", sources({ baked, settled: true }));
    assert.deepEqual([late.show, late.priceReady, late.product?.price], [true, true, 2000]);
    // an answer that arrives after the wait is still used
    assert.equal(resolveCard("b", sources({ baked, settled: true, live: { b: product(2, { price: 2222 }) } })).product?.price, 2222);
  });
});

const para = (text: string, slug?: string) => `<p>${slug ? `<a href="/product/${slug}">${text}</a> ` : ""}${text} text.</p>`;
const list = (...slugs: string[]) => `<ul>${slugs.map((s) => `<li><a href="/product/${s}">${s}</a></li>`).join("")}</ul>`;

describe("where the cards in the text go", () => {
  it("splits an article into its top-level blocks and joins back to the same HTML", () => {
    const html = `<h2>One</h2>\n<p>Text <em>here</em>.</p>\n<ul><li>a<ul><li>nested</li></ul></li></ul>\n<table><tbody><tr><td>x</td></tr></tbody></table><blockquote><p>quote</p></blockquote>tail`;
    const blocks = splitBlocks(html);
    assert.equal(blocks.map((block) => block.html).join(""), html);
    assert.deepEqual(blocks.filter((block) => block.tag).map((block) => block.tag), ["h2", "p", "ul", "table", "blockquote"]);
    assert.ok(blocks.find((block) => block.tag === "ul")?.html.includes("nested"), "a nested list stays inside its list");
  });

  it("puts a card after the paragraph that first mentions the product", () => {
    const html = para("one") + para("two", "a") + para("three") + para("four", "a");
    const plan = planInlineCards(html, ["a"], HOST);
    assert.deepEqual(plan, [{ slug: "a", after: 1 }]);
  });

  it("puts one card for a product and never repeats it", () => {
    const html = para("x", "a") + para("y") + para("z") + para("w") + para("v", "a");
    assert.equal(planInlineCards(html, ["a", "a"], HOST).length, 1);
  });

  it("never puts a card inside a list, table, heading or quote: a link there puts it after the whole block", () => {
    const html = para("intro") + list("a", "b") + para("mid") + para("mid2") + `<table><tr><td><a href="/product/c">c</a></td></tr></table>` + para("end");
    const blocks = splitBlocks(html);
    const plan = planInlineCards(html, ["a", "c"], HOST);
    for (const { after } of plan) assert.ok(blocks[after].tag !== null, "after a real block");
    assert.deepEqual(plan.map((entry) => blocks[entry.after].tag), ["ul", "table"]);
    const out = insertInlineCards(html, plan, { a: "<aside>CARD-A</aside>", c: "<aside>CARD-C</aside>" });
    assert.ok(out.includes("</ul><aside>CARD-A</aside>"));
    assert.ok(out.includes("</table><aside>CARD-C</aside>"));
    assert.ok(!/<li>[^]*CARD[^]*<\/li>/.test(out), "not inside a list item");
  });

  it("moves a card that would sit straight after a heading to after the next paragraph", () => {
    const html = `<h2><a href="/product/a">A</a></h2>` + para("one") + para("two");
    const plan = planInlineCards(html, ["a"], HOST);
    assert.deepEqual(plan, [{ slug: "a", after: 1 }]);
  });

  it("never puts two cards back to back: the second moves on to after a later paragraph, and is left out when there is none", () => {
    const html = para("x", "a") + para("y", "b") + para("z", "c");
    const plan = planInlineCards(html, ["a", "b", "c"], HOST);
    const gaps = plan.map((entry, i) => (i === 0 ? Infinity : entry.after - plan[i - 1].after));
    assert.ok(gaps.every((gap) => gap > MIN_BLOCKS_BETWEEN_CARDS), `cards are more than ${MIN_BLOCKS_BETWEEN_CARDS} blocks apart: ${JSON.stringify(plan)}`);
    assert.equal(planInlineCards(para("x", "a") + para("y", "b"), ["a", "b"], HOST).length, 1, "nowhere to move the second: left out");
    // none of the cards is next to another in the finished HTML
    const longer = para("1", "a") + para("2", "b") + para("3") + para("4") + para("5") + para("6") + para("7") + para("8");
    const out = insertInlineCards(longer, planInlineCards(longer, ["a", "b"], HOST), { a: "<aside>A</aside>", b: "<aside>B</aside>" });
    assert.ok(!out.includes("</aside><aside>"));
  });

  it("only places cards for the products asked for, and leaves an article without products exactly as it is", () => {
    const html = para("x", "a") + para("y", "b");
    assert.deepEqual(planInlineCards(html, [], HOST), []);
    assert.equal(insertInlineCards(html, [], {}), html);
    assert.deepEqual(planInlineCards(html, ["unknown"], HOST), []);
    assert.equal(insertInlineCards("<p>No products.</p>", planInlineCards("<p>No products.</p>", [], HOST), {}), "<p>No products.</p>");
  });

  it("does not read the links inside a card it has already placed", () => {
    const html = para("x", "a") + `<aside data-shop-this-article><a href="/product/b">B</a></aside>` + para("y") + para("z") + para("w", "b");
    const plan = planInlineCards(html, ["a", "b"], HOST);
    const blocks = splitBlocks(html);
    assert.equal(blocks[plan.find((entry) => entry.slug === "b")?.after ?? 0].html.includes("w text"), true, "b's first mention is the author's, later in the text");
  });
});

describe("the card in the text", () => {
  const card = articleInlineCardHtml({ slug: "tea-jar", name: `Tea "jar" <b>&</b>`, image: { url: "https://x/y-1200.webp", url_400: "https://x/y-400.webp", url_800: "https://x/y-800.webp" }, priceText: "৳1,450", oldPriceText: "৳1,800" });

  it("is a fixed-height block with the name linked, the picture 80 px and lazy, and escapes what it is given", () => {
    assert.match(card, /^<aside data-shop-this-article data-article-card="tea-jar"/);
    assert.match(card, /h-\[6\.5rem\]/);
    assert.match(card, /href="\/product\/tea-jar"/);
    assert.match(card, /width="80" height="80" loading="lazy"/);
    assert.ok(card.includes("Tea &quot;jar&quot; &lt;b&gt;&amp;&lt;/b&gt;"));
    assert.ok(!card.includes("<b>"));
  });

  it("holds the price back (kept room, hidden) until the live one is written in, and shows the sale with the old price struck through", () => {
    assert.match(card, /data-card-price data-live-pending class="invisible/);
    assert.match(card, /data-card-old data-live-pending class="invisible[^"]*line-through">৳1,800</);
  });

  it("has an empty old-price slot, and no picture, when there is neither", () => {
    const plain = articleInlineCardHtml({ slug: "a", name: "A", image: null, priceText: "৳1", oldPriceText: null });
    assert.match(plain, /data-card-old[^>]*><\/span>/);
    assert.ok(!plain.includes("<img"));
  });
});

describe("in the page", () => {
  it("has one switch for the cards in the text, on by default, in the config file", () => {
    assert.match(source("./config.ts"), /export const ARTICLE_INLINE_PRODUCT_CARDS = true;/);
    assert.match(source("../components/BlogDetail.tsx"), /if \(!ARTICLE_INLINE_PRODUCT_CARDS\) return body\.html;/);
  });

  it("shows the section only when there are cards, as the shop's own card with a square photo and an Order now link", () => {
    const section = source("../components/ArticleProductSection.tsx");
    assert.match(section, /if \(cards\.length === 0\) return null;/);
    assert.match(section, /<ProductCard [^>]*imageRatio="1\/1" cta="order"/);
    assert.match(section, /Shop this article/);
    assert.match(section, /grid-cols-2 [^"]*sm:grid-cols-3/);
  });

  it("leaves the shop's lists as they were: the card defaults are the 4:5 photo and the cart button", () => {
    const card = source("../components/ProductCard.tsx");
    assert.match(card, /imageRatio = "4\/5"/);
    assert.match(card, /cta = "cart"/);
    assert.match(card, /priceReady = true/);
  });

  it("builds the section from the build's own product list (one pass, no request for a product that may be gone), and reads each live", () => {
    assert.match(source("./api.ts"), /export async function getArticleProducts[\s\S]*getAllProducts\(\)/);
    assert.match(source("./useArticleProducts.ts"), /error\.status === 404\) return null/);
    assert.match(source("../app/blog/[slug]/page.tsx"), /getArticleProducts\(articleProductSlugs\(article\.content\)\)/);
  });

  it("reports view_item_list once, when the section is seen and its prices are known", () => {
    const section = source("../components/ArticleProductSection.tsx");
    assert.match(section, /trackViewItemList\(/);
    assert.match(section, /IntersectionObserver/);
    assert.match(section, /reported\.current/);
  });

  it("says nothing about the shop's history or its former owners in public copy", () => {
    for (const path of ["./articleProducts.ts", "./articleCardHtml.ts", "../components/ArticleProductSection.tsx", "../components/BlogDetail.tsx"]) {
      assert.doesNotMatch(source(path), /since\s+20(?:03)|\bfast[\s-]?signs/i, path);
    }
  });
});
