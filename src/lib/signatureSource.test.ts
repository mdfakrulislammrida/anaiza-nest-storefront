import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

// The rules that can be read straight from the source: where a shadow, a gradient, a seal, a pour line or a burgundy
// fill may be written. A page-level check needs a browser (scripts/signature-probe.cjs); this one runs in `npm test`
// and stops the next change from adding a second one without anyone deciding to.
const srcDir = fileURLToPath(new URL("..", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}${entry.name}`;
    if (entry.isDirectory()) return walk(`${path}/`);
    return /\.(tsx|css)$/.test(entry.name) ? [path] : [];
  });
}

const files = walk(srcDir).map((path) => ({
  name: relative(srcDir, path).replace(/\\/g, "/"),
  text: readFileSync(path, "utf8"),
}));

function filesWith(pattern: RegExp): string[] {
  return files.filter((file) => pattern.test(file.text)).map((file) => file.name).sort();
}

describe("signature visuals in the source", () => {
  it("has no box-shadow written inline: the only shadow is the product one in globals.css", () => {
    assert.deepEqual(filesWith(/shadow-\[/), []);
    assert.deepEqual(filesWith(/box-shadow\s*:/).filter((name) => name !== "app/globals.css"), []);
  });

  it("has no shadow on a product card or the product gallery, only on a landing page's product photograph", () => {
    assert.deepEqual(filesWith(/\bshadow-warm\b/).filter((name) => name !== "app/globals.css"), [
      "components/landing/LandingBlocks.tsx",
    ]);
  });

  it("allows a gradient only as a marked text scrim, plus the read-more fade", () => {
    // Hero.tsx: the one 120 px fade at the edge of the hero's text panel when a picture is set (deepink at the panel's own
    // opacity to nothing; see docs/signature-checks.md).
    // RitualsSection: the dark band under a ritual card's title and line, so the words read on any photograph.
    const scrimFiles = ["components/Hero.tsx", "components/HeroSlider.tsx", "components/home/RitualsSection.tsx", "components/landing/LandingBlocks.tsx"];
    assert.deepEqual(filesWith(/\bbg-gradient-/), scrimFiles);
    for (const name of scrimFiles) {
      const text = files.find((file) => file.name === name)?.text ?? "";
      const lines = text.split("\n").filter((line) => line.includes("bg-gradient-"));
      assert.ok(lines.length > 0 && lines.every((line) => line.includes("data-scrim")), `${name}: every gradient carries data-scrim`);
    }
    assert.deepEqual(filesWith(/linear-gradient\(/), ["app/prose.css"]);
  });

  it("draws the pour line in the home hero, the footer where the page has no other, and a ritual card without a picture (the owner's choice), and the seal in one (an empty state: never on a product photograph)", () => {
    assert.deepEqual(filesWith(/<PourLine\b/), ["components/Footer.tsx", "components/Hero.tsx", "components/home/RitualsSection.tsx"]);
    // On a ritual card it is drawn only when the card has no picture.
    assert.match(files.find((file) => file.name === "components/home/RitualsSection.tsx")?.text ?? "", /\{!card\.image && <PourLine className="pour-line-gold left-6" length="2\.5rem" \/>\}/);
    assert.deepEqual(filesWith(/<Seal\b/), ["components/EmptyState.tsx"]);
  });

  it("puts no Gift-ready seal, badge or tag on or beside a product photograph (cards, gallery, cart, wishlist)", () => {
    const photoFiles = ["components/ProductCard.tsx", "components/ProductGallery.tsx", "components/CartDrawer.tsx", "components/CartLineItem.tsx", "app/wishlist/page.tsx"];
    assert.deepEqual(filesWith(/Gift-ready/i).filter((name) => photoFiles.includes(name)), []);
    // The product page may only name it to leave it out of the trust row.
    const detail = files.find((file) => file.name === "components/ProductDetail.tsx")?.text ?? "";
    const mentions = detail.match(/.*Gift-ready.*/gi) ?? [];
    assert.equal(mentions.length, 1);
    assert.match(mentions[0], /omit=/);
  });

  it("writes one radius, 2px: no pill, circle or arbitrary radius (the seal is the one round thing, and the product gallery's photo dots and the Shop the table dots, round by the owner's choice)", () => {
    // ShopTableSection: the product dots on the table photograph (44 px buttons and their centre), marked data-round.
    // ProductGallery: the small round dots and their pill over the foot of a photograph on a phone (marked data-round, which the page probe also reads).
    assert.deepEqual(filesWith(/\brounded-(full|sm|md|lg|xl|2xl|3xl)\b/).filter((name) => name !== "components/Seal.tsx" && name !== "components/ProductGallery.tsx" && name !== "components/home/ShopTableSection.tsx"), []);
    const table = files.find((file) => file.name === "components/home/ShopTableSection.tsx")?.text ?? "";
    const dots = table.split("\n").filter((line) => /\brounded-(full|sm|md|lg|xl|2xl|3xl)\b/.test(line));
    assert.ok(dots.length > 0 && dots.every((line) => line.includes("data-round")), "only the table dots are round in Shop the table");
    const gallery = files.find((file) => file.name === "components/ProductGallery.tsx")?.text ?? "";
    const round = gallery.split("\n").filter((line) => /\brounded-(full|sm|md|lg|xl|2xl|3xl)\b/.test(line));
    assert.ok(round.length > 0 && round.every((line) => line.includes("data-round") || /h-2 rounded-full/.test(line)), "only the dots and their pill are round in the gallery");
    assert.deepEqual(filesWith(/\brounded-\[/), []);
  });

  it("puts a burgundy fill only on the order buttons, never on the landing page's blocks", () => {
    assert.deepEqual(filesWith(/\bbg-burgundy\b/), [
      "app/cart/page.tsx",
      "components/AddToCartForm.tsx",
      "components/CheckoutForm.tsx",
    ]);
  });

  it("writes no upper-case text (but for the wallet transaction id, which is typed in capitals)", () => {
    assert.deepEqual(filesWith(/\buppercase\b/), ["components/WalletPaymentPanel.tsx"]);
  });

  it("marks every decorative svg as hidden from screen readers", () => {
    const missing = files.flatMap((file) =>
      [...file.text.matchAll(/<svg\b[^>]*>/gs)].filter((match) => !match[0].includes("aria-hidden")).map(() => file.name),
    );
    assert.deepEqual(missing, []);
  });
});
