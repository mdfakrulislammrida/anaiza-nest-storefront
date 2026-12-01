import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { BODY_INSET, MAX_PT, MIN_PT, cleanGiftMessage, giftCardFontCqw, giftCardFontPt } from "./giftCard.ts";

const read = (path: string) => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const preview = read("../components/GiftCardPreview.tsx");
const checkout = read("../components/CheckoutForm.tsx");
const confirmation = read("../app/order-confirmation/page.tsx");

test("a short message gets the largest size, a long one shrinks, never below the minimum", () => {
  assert.equal(giftCardFontPt("Happy birthday, Ammu!"), MAX_PT);

  const long = "Thank you for every cup of tea we shared this year. ".repeat(8).trim();
  const size = giftCardFontPt(long);
  assert.ok(size < MAX_PT && size >= MIN_PT, `got ${size}`);

  assert.equal(giftCardFontPt("Line\n".repeat(80)), MIN_PT);
  assert.equal(giftCardFontPt("x".repeat(5000)), MIN_PT);
});

test("more text never makes the letters bigger (the preview only ever shrinks while typing)", () => {
  let previous = MAX_PT;
  let text = "";
  for (let i = 0; i < 200; i++) {
    text += i % 37 === 36 ? "\n" : "ক";
    const size = giftCardFontPt(text);
    assert.ok(size <= previous, `size grew at ${i}: ${previous} -> ${size}`);
    previous = size;
  }
});

test("Bangla is measured by letters, so conjuncts do not count as extra lines", () => {
  const bangla = "শুভ জন্মদিন! ক্ষমা, স্ত্রী, ত্রিশ, কর্ম, সূর্য, শ্রদ্ধা।";
  assert.equal(giftCardFontPt(bangla), MAX_PT);
});

test("the size is a share of the card width, so it scales with the card", () => {
  // 14 pt on a 105 mm card = 4.7% of its width.
  assert.equal(giftCardFontCqw("Hi"), 4.7);
  assert.ok(giftCardFontCqw("Line\n".repeat(80)) < giftCardFontCqw("Hi"));
});

test("clean-up keeps line breaks, drops trailing spaces and extra empty lines", () => {
  assert.equal(cleanGiftMessage("  Hello  \r\nworld\r\n\r\n\r\n\r\nLove "), "Hello\nworld\n\nLove");
  assert.equal(cleanGiftMessage("   \n "), "");
  assert.equal(cleanGiftMessage(null), "");
});

test("the text sits in the same body area as the printed card (template margins)", () => {
  assert.deepEqual(BODY_INSET, { top: "17.30%", bottom: "22.64%", side: "14.76%" });
});

test("the preview is a fixed A6 shape, text is rendered by React (escaped), no message hides it", () => {
  assert.match(preview, /aspect-\[105\/148\]/);
  assert.match(preview, /\[container-type:inline-size\]/);
  assert.match(preview, /if \(text === ""\) return null;/);
  assert.match(preview, /\{text\}/);
  assert.doesNotMatch(preview, /dangerouslySetInnerHTML/);
  assert.match(preview, /whitespace-pre-line break-words/);
  assert.match(preview, /url\(\/images\/gift-card-a6\.png\)/);
  assert.match(preview, /var\(--font-fraunces\), var\(--font-bn-sans\)/);
  // A picture only: no download for customers.
  assert.doesNotMatch(preview, /\.pdf|href=|<a\s|download=/i);
  assert.ok(fs.existsSync(new URL("../../public/images/gift-card-a6.png", import.meta.url)));
});

test("checkout shows the live preview of what is typed, the confirmation shows the card read-only", () => {
  assert.match(checkout, /<GiftCardPreview message=\{giftMessage\} \/>/);
  assert.match(confirmation, /<GiftCardPreview message=\{order\.gift_message\} label="Your gift note card" \/>/);
});
