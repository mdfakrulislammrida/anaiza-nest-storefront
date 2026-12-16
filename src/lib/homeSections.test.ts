import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  GIFT_BUDGETS,
  GIFT_OCCASIONS,
  GIFT_WHO,
  corporateBand,
  giftFinderBand,
  giftFinderHref,
  hasCorporate,
  hasReviews,
  hasRituals,
  hasShopTable,
  hasUnboxing,
  image,
  phoneDot,
  pointInCover,
  reviews,
  rituals,
  safeHref,
  shopTable,
  unboxing,
} from "./homeSections.ts";
import { PRICE_RANGES } from "./priceRanges.ts";

const source = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const component = (name: string) => source(`../components/home/${name}.tsx`);

const picture = (over: Record<string, unknown> = {}) => ({
  src: "https://api.anaizanest.com/storage/homepage/generated/a-2400.webp",
  srcset: "https://api.anaizanest.com/storage/homepage/generated/a-640.webp 640w, https://api.anaizanest.com/storage/homepage/generated/a-2400.webp 2400w",
  width: 2400,
  height: 1200,
  alt: "A laid tea table",
  focal: { x: 50, y: 50 },
  ...over,
});

const product = (over: Record<string, unknown> = {}) => ({
  id: 7,
  slug: "celadon-cup",
  name: "Celadon cup",
  price: 1450,
  sale_price: null,
  effective_price: 1450,
  image: "https://api.anaizanest.com/storage/products/cup-400.webp",
  in_stock: true,
  has_variants: false,
  ...over,
});

describe("settings that are missing or broken never break a section", () => {
  it("reads null, a string, a list or nonsense as empty", () => {
    for (const junk of [null, undefined, "x", 42, [], { cards: "no", items: {}, dots: null }]) {
      assert.equal(hasRituals(rituals(junk)), false);
      assert.equal(hasUnboxing(unboxing(junk)), false);
      assert.equal(hasShopTable(shopTable(junk)), false);
      assert.equal(hasCorporate(corporateBand(junk)), false);
      assert.equal(hasReviews(reviews(junk)), false);
      assert.deepEqual(giftFinderBand(junk), { eyebrow: null, title: null, text: null, button_text: null });
    }
  });

  it("drops a picture without a source or a size, and keeps the focal point inside 0 to 100", () => {
    assert.equal(image(null), null);
    assert.equal(image({ src: "x.webp", width: 0, height: 10 }), null);
    assert.equal(image({ src: "", width: 10, height: 10 }), null);
    const img = image(picture({ alt: null, focal: { x: 140, y: "top" } }));
    assert.deepEqual(img?.focal, { x: 100, y: 50 });
    assert.equal(img?.alt, "");
  });

  it("never links to something that is not a site path or a web address", () => {
    assert.equal(safeHref("/shop"), "/shop");
    assert.equal(safeHref("https://example.com/a"), "https://example.com/a");
    for (const bad of ["javascript:alert(1)", "//evil.example", "data:text/html,x", "", "   ", null]) assert.equal(safeHref(bad), null);
  });

  it("trims words and treats blank ones as missing", () => {
    assert.deepEqual(giftFinderBand({ eyebrow: "  ", title: " Find a gift ", text: "", button_text: "Start" }), {
      eyebrow: null,
      title: "Find a gift",
      text: null,
      button_text: "Start",
    });
  });
});

describe("Gifting rituals", () => {
  it("keeps cards with a title and a link, at most six, and shows nothing without a card", () => {
    const card = (title: unknown, href: unknown) => ({ title, line: "One line.", href, image: picture({ width: 1200, height: 1500 }) });
    const data = rituals({
      eyebrow: "Small rituals",
      title: "Gifting rituals",
      cards: [card("Morning tea", "/category/tea-sets"), card("", "/shop"), card("No link", "javascript:x"), ...Array.from({ length: 6 }, (_, i) => card(`Card ${i}`, "/shop"))],
    });
    assert.equal(data.cards.length, 6);
    assert.equal(data.cards[0].title, "Morning tea");
    assert.equal(data.cards[0].image?.width, 1200);
    assert.equal(hasRituals(rituals({ title: "Only a title", cards: [] })), false);
  });

  it("leaves out a section link with no words, and a card without a picture or line keeps its title", () => {
    const data = rituals({ link: { text: null, href: "/shop" }, cards: [{ title: "Eid visit", href: "/gift-finder", image: null, line: null }] });
    assert.equal(data.link, null);
    assert.deepEqual(data.cards[0], { title: "Eid visit", line: null, image: null, href: "/gift-finder" });
    assert.deepEqual(rituals({ link: { text: "See every ritual", href: "/shop" }, cards: [] }).link, { text: "See every ritual", href: "/shop" });
  });

  it("is a swipe rail on a phone with no autoplay, and a grid with auto-fit 260px columns on wide screens", () => {
    const rail = component("RitualsSection") + component("SectionParts");
    assert.match(rail, /snap-x snap-mandatory/);
    assert.match(rail, /overflow-x-auto/);
    assert.match(rail, /w-\[300px\]/);
    assert.match(rail, /repeat\(auto-fit,minmax\(260px,1fr\)\)/);
    assert.match(rail, /Swipe to see more →/);
    assert.doesNotMatch(rail, /setInterval\(|setTimeout\(|requestAnimationFrame\(|\.scrollTo\(|\.scrollBy\(/);
    assert.match(rail, /motion-safe:hover:-translate-y-1/);
  });
});

describe("Unboxing", () => {
  it("shows a section with one or two pictures, and none without", () => {
    assert.equal(hasUnboxing(unboxing({ title: "Opened slowly" })), false);
    assert.equal(hasUnboxing(unboxing({ closed: picture() })), true);
    const both = unboxing({ title: "Opened slowly", text: "The ribbon, then the piece.", closed: picture(), opened: picture({ alt: "Opened" }) });
    assert.equal(both.opened?.alt, "Opened");
  });

  it("cross-fades only with motion allowed, uses real buttons, and taps the picture on a phone", () => {
    const code = component("UnboxingSection");
    assert.match(code, /motion-safe:transition-opacity motion-safe:duration-\[600ms\]/);
    assert.match(code, /aria-pressed/);
    assert.match(code, /Tap to open/);
    assert.match(code, /Tap to close/);
    assert.match(code, /aspect-\[4\/5\] w-full overflow-hidden rounded-btn bg-linen sm:aspect-\[4\/3\]/);
  });
});

describe("Shop the table", () => {
  const table = (over: Record<string, unknown> = {}) =>
    shopTable({
      title: "Shop the table",
      desktop: picture(),
      mobile: null,
      dots: [{ x: 50, y: 40, mobile_x: null, mobile_y: null, product: product() }],
      ...over,
    });

  it("needs the wide picture and at least one dot, at most five, and drops a dot without a product", () => {
    assert.equal(hasShopTable(table({ desktop: null })), false);
    assert.equal(hasShopTable(table({ dots: [] })), false);
    const many = table({ dots: [{ x: 10, y: 10, product: null }, ...Array.from({ length: 7 }, (_, i) => ({ x: i * 10, y: 50, product: product({ id: i }) }))] });
    assert.equal(many.dots.length, 5);
    assert.equal(many.dots[0].product.id, 0);
  });

  it("uses the phone position when there is one, else the wide one on a phone picture", () => {
    const own = table({ mobile: picture({ width: 1200, height: 1500 }), dots: [{ x: 20, y: 30, mobile_x: 60, mobile_y: null, product: product() }] });
    assert.deepEqual(phoneDot(own.dots[0], own), { x: 60, y: 30 });

    const wide = table({ mobile: picture({ width: 1200, height: 1500 }), dots: [{ x: 20, y: 30, product: product() }] });
    assert.deepEqual(phoneDot(wide.dots[0], wide), { x: 20, y: 30 });
  });

  it("without a phone picture, moves a dot to where it sits on the wide picture cut to 4:5 at its focal point, or hides it when cut off", () => {
    // 2:1 cut to 4:5 shows 40% of the width; centred, that is 30% to 70%.
    const t = table();
    assert.deepEqual(phoneDot({ ...t.dots[0], x: 50, y: 40 }, t), { x: 50, y: 40 });
    assert.deepEqual(phoneDot({ ...t.dots[0], x: 30, y: 40 }, t), { x: 0, y: 40 });
    assert.deepEqual(phoneDot({ ...t.dots[0], x: 60, y: 40 }, t), { x: 75, y: 40 });
    assert.equal(phoneDot({ ...t.dots[0], x: 10, y: 40 }, t), null);

    // Focal point on the left edge: the first 40% is shown.
    assert.deepEqual(pointInCover({ x: 20, y: 50 }, { width: 2, height: 1, focal: { x: 0, y: 50 } }, { width: 4, height: 5 }), { x: 50, y: 50 });
  });

  it("has no cart button: the card links to the product page with a plain <a>, and adds nothing to the cart", () => {
    const code = component("ShopTableSection");
    assert.doesNotMatch(code, /addItem|useCart|trackAddToCart/);
    assert.match(code, /<a href=\{`\/product\/\$\{current\.product\.slug\}`\}/);
    assert.match(code, /View piece →/);
    assert.match(code, /aria-label=\{dot\.product\.name\}/);
    assert.match(code, /h-11 w-11/);
    assert.match(code, /left-\[var\(--mx\)\] top-\[var\(--my\)\].*sm:left-\[var\(--x\)\] sm:top-\[var\(--y\)\]/);
    assert.match(code, /ring-gold/);
    assert.match(code, /line-through/);
  });
});

describe("Gift finder band", () => {
  it("offers the five people, the five occasions and the shop's four budgets", () => {
    assert.deepEqual([...GIFT_WHO], ["Parents", "Partner", "Friend", "Boss or team", "Newlyweds"]);
    assert.deepEqual([...GIFT_OCCASIONS], ["Eid", "Wedding", "Birthday", "Housewarming", "Just because"]);
    assert.deepEqual(GIFT_BUDGETS.map((budget) => budget.label), PRICE_RANGES.map((range) => range.tile));
    assert.deepEqual(GIFT_BUDGETS.map((budget) => budget.value), ["0-1500", "1500-3000", "3000-6000", "6000-plus"]);
  });

  it("takes the answers to the gift finder in the address, leaving out the ones not chosen", () => {
    assert.equal(giftFinderHref({}), "/gift-finder");
    assert.equal(giftFinderHref({ who: "Boss or team", occasion: null, budget: "1500-3000" }), "/gift-finder?who=Boss+or+team&budget=1500-3000");
    assert.equal(giftFinderHref({ who: "Parents", occasion: "Eid", budget: "6000-plus" }), "/gift-finder?who=Parents&occasion=Eid&budget=6000-plus");
  });

  it("shows one question at a time on a phone, with the three-step line, Back and a full-width button", () => {
    const code = component("GiftFinderBand");
    assert.match(code, /index === step \? "block" : "hidden"\} sm:block/);
    assert.match(code, /grid grid-cols-3 gap-2 sm:hidden/);
    assert.match(code, /← Back/);
    assert.match(code, /w-full/);
    assert.match(code, /grid-cols-2/);
    assert.match(code, /CTA\.findGift/);
  });
});

describe("Corporate band and customer reviews", () => {
  it("shows the corporate band only with words, and its button only with words and a link", () => {
    assert.equal(hasCorporate(corporateBand({ image: picture() })), false);
    const band = corporateBand({ title: "Gifts for your team", button_text: "Ask for a quotation", link: { text: null, href: "/corporate-gifting" } });
    assert.deepEqual(band.link, { text: "Ask for a quotation", href: "/corporate-gifting" });
    assert.equal(corporateBand({ title: "T", button_text: null, link: { text: null, href: "/x" } }).link, null);
    assert.equal(corporateBand({ title: "T", button_text: "Go", link: { href: "javascript:x" } }).link, null);
  });

  it("keeps reviews with a name and words, a rating only from 1 to 5, at most six, and nothing without one", () => {
    const item = (id: number, over: Record<string, unknown> = {}) => ({ id, customer_name: `Customer ${id}`, quote: "Lovely set.", rating: 5, photo_url: null, ...over });
    const data = reviews({ items: [item(1, { rating: 9 }), item(2, { quote: "" }), ...Array.from({ length: 7 }, (_, i) => item(10 + i))] });
    assert.equal(data.items.length, 6);
    assert.equal(data.items[0].rating, null);
    assert.equal(hasReviews(reviews({ title: "Kind words", items: [] })), false);
  });

  it("is a swipe rail of 270px cards on a phone, with no autoplay", () => {
    const code = component("ReviewsSection");
    assert.match(code, /w-\[270px\]/);
    assert.match(code, /\$\{RAIL\}/);
    assert.doesNotMatch(code, /setInterval\(|setTimeout\(|requestAnimationFrame\(|\.scrollTo\(|\.scrollBy\(/);
    assert.match(code, /italic/);
  });
});

describe("every new section", () => {
  const names = ["RitualsSection", "UnboxingSection", "ShopTableSection", "GiftFinderBand", "CorporateBand", "ReviewsSection", "SectionParts"];

  it("loads its pictures lazily with a size, never early, and uses no animation library", () => {
    const parts = component("SectionParts");
    assert.match(parts, /loading="lazy"/);
    assert.match(parts, /decoding="async"/);
    assert.match(parts, /width=\{image\.width\}/);
    for (const name of names) {
      const code = component(name);
      assert.doesNotMatch(code, /priority|fetchPriority="high"|loading="eager"|framer-motion|from "motion/, name);
    }
  });

  it("is wired into the homepage by its type, and an unknown type is still skipped", () => {
    const home = source("../components/HomeClient.tsx");
    for (const type of ["rituals", "unboxing", "shop_table", "gift_finder", "corporate", "testimonials"]) assert.match(home, new RegExp(`case "${type}":`));
    assert.match(home, /default:\s*\n\s*\/\/ Forward-compatible/);
  });
});

describe("HP3 polish", () => {
  it("puts the rituals link under the cards below 768px, and beside the title from 768px", () => {
    const code = component("RitualsSection");
    assert.match(code, /mb-8 hidden min-h-11 items-center .* md:inline-flex/);
    assert.match(code, /mt-4 inline-flex min-h-11 items-center .* md:hidden/);
    assert.equal(code.match(/\{data\.link\.text\} →/g)?.length, 2);
  });

  it("draws a gold 40px pour line on a ritual card only when it has no picture", () => {
    assert.match(component("RitualsSection"), /\{!card\.image && <PourLine className="pour-line-gold left-6" length="2\.5rem" \/>\}/);
  });

  it("tells the visitor what the dots do: tap on a phone, click on a wide screen", () => {
    const code = component("ShopTableSection");
    assert.match(code, /<span className="sm:hidden">Tap a dot to see each piece\.<\/span>/);
    assert.match(code, /<span className="hidden sm:inline">Click a dot to see each piece\.<\/span>/);
  });

  it("pulses the dots twice when the picture first comes into view, in CSS, and not at all with reduced motion", () => {
    const code = component("ShopTableSection");
    assert.match(code, /IntersectionObserver/);
    assert.match(code, /el\.dataset\.pulse = "true";\s*observer\.disconnect\(\);/);
    assert.match(code, /className="dot-pulse /);
    const css = source("../app/globals.css");
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .dot-pulse"));
    assert.match(block, /animation: dot-pulse-grow 1\.1s ease-out 2;/);
    assert.match(block, /animation: dot-pulse-ring 1\.1s ease-out 2;/);
    assert.match(css, /@keyframes dot-pulse-grow \{[\s\S]*?scale: 1\.08;/);
    assert.doesNotMatch(css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .dot-pulse")), /\.dot-pulse\[data-pulse/);
  });
});
