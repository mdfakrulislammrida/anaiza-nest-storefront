// The gift-note card preview: the same A6 card the shop prints (the owner's background, the message centred in the empty middle, Fraunces for
// English and Hind Siliguri for Bangla), drawn on screen. Its size never depends on the text, so typing cannot move the page: the card keeps
// the A6 shape and only the letters get smaller for a longer message, in the same steps the printed card uses (14 pt down to 9.5 pt).

/** A6 and the body area of the owner's template, in mm. */
export const CARD_MM = { width: 105, height: 148, side: 15.5, top: 25.6, bottom: 33.5 } as const;

export const MAX_PT = 14;
export const MIN_PT = 9.5;
const STEP = 0.5;
const LINE_HEIGHT = 1.5;
const PT_TO_MM = 0.3528;
/** An average letter is about half as wide as the font size (Fraunces and Hind Siliguri are both close to this). */
const CHAR_WIDTH_EM = 0.5;

/** Same clean-up as the printed card: one kind of line break, no trailing spaces, at most one empty line in a row. */
export function cleanGiftMessage(message: string | null | undefined): string {
  return (message ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** How many lines the message takes at this size, estimated from the line length the card allows. */
function linesAt(message: string, pt: number): number {
  const sizeMm = pt * PT_TO_MM;
  const perLine = Math.max(1, Math.floor((CARD_MM.width - 2 * CARD_MM.side) / (sizeMm * CHAR_WIDTH_EM)));
  return message.split("\n").reduce((sum, line) => sum + Math.max(1, Math.ceil(Array.from(line).length / perLine)), 0);
}

/** The font size (pt on the printed card) for this message: the largest step that fits, never below MIN_PT. */
export function giftCardFontPt(message: string): number {
  const area = CARD_MM.height - CARD_MM.top - CARD_MM.bottom;
  for (let pt = MAX_PT; pt >= MIN_PT; pt -= STEP) {
    if (linesAt(message, pt) * pt * PT_TO_MM * LINE_HEIGHT <= area) return pt;
  }
  return MIN_PT;
}

/** The same size as a share of the card's width, so the preview scales with the card (CSS container units). */
export function giftCardFontCqw(message: string): number {
  return Math.round(((giftCardFontPt(message) * PT_TO_MM) / CARD_MM.width) * 10000) / 100;
}

/** The body area as percentages of the card, for positioning the text over the background. */
export const BODY_INSET = {
  top: `${((CARD_MM.top / CARD_MM.height) * 100).toFixed(2)}%`,
  bottom: `${((CARD_MM.bottom / CARD_MM.height) * 100).toFixed(2)}%`,
  side: `${((CARD_MM.side / CARD_MM.width) * 100).toFixed(2)}%`,
} as const;
