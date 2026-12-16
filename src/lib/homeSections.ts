// The newer homepage sections (Gifting rituals, Unboxing, Shop the table, Gift finder band, Corporate band, Customer reviews): their settings as the
// API sends them, read defensively. Anything missing, empty or of the wrong kind becomes null (or an empty list), so a component can leave that part
// out instead of breaking; a section with nothing to show renders nothing. Kept free of React so it can be tested with `npm test`.
import { PRICE_RANGES } from "./priceRanges.ts";

export const SETTINGS_SECTION_TYPES = ["rituals", "unboxing", "shop_table", "gift_finder", "corporate", "testimonials"] as const;
export type SettingsSectionType = (typeof SETTINGS_SECTION_TYPES)[number];

export interface SectionImage {
  src: string;
  srcset: string;
  width: number;
  height: number;
  alt: string;
  focal: { x: number; y: number };
}

export interface SectionLink {
  text: string | null;
  href: string;
}

export interface RitualCard {
  title: string;
  line: string | null;
  image: SectionImage | null;
  href: string;
}

export interface Rituals {
  eyebrow: string | null;
  title: string | null;
  link: SectionLink | null;
  cards: RitualCard[];
}

export interface Unboxing {
  eyebrow: string | null;
  title: string | null;
  text: string | null;
  closed: SectionImage | null;
  opened: SectionImage | null;
}

export interface DotProduct {
  id: number;
  slug: string;
  name: string;
  price: number;
  sale_price: number | null;
  effective_price: number;
  image: string | null;
  in_stock: boolean;
  has_variants: boolean;
}

export interface TableDot {
  x: number;
  y: number;
  mobile_x: number | null;
  mobile_y: number | null;
  product: DotProduct;
}

export interface ShopTable {
  eyebrow: string | null;
  title: string | null;
  desktop: SectionImage | null;
  mobile: SectionImage | null;
  dots: TableDot[];
}

export interface GiftFinderBand {
  eyebrow: string | null;
  title: string | null;
  text: string | null;
  button_text: string | null;
}

export interface CorporateBand {
  eyebrow: string | null;
  title: string | null;
  text: string | null;
  button_text: string | null;
  link: SectionLink | null;
  image: SectionImage | null;
}

export interface Review {
  id: number;
  customer_name: string;
  photo_url: string | null;
  quote: string;
  rating: number | null;
}

export interface Reviews {
  eyebrow: string | null;
  title: string | null;
  items: Review[];
}

type Bag = Record<string, unknown>;

const bag = (value: unknown): Bag => (value && typeof value === "object" && !Array.isArray(value) ? (value as Bag) : {});
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function number(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function percent(value: unknown): number | null {
  const n = number(value);
  return n === null ? null : Math.max(0, Math.min(100, n));
}

/** A site path or an http(s) address; anything else (javascript:, data:, junk) is no link. */
export function safeHref(value: unknown): string | null {
  const href = text(value);
  if (href === null) return null;
  if (href.startsWith("/") && !href.startsWith("//")) return href;
  return /^https?:\/\//i.test(href) ? href : null;
}

export function isExternal(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

export function image(value: unknown): SectionImage | null {
  const raw = bag(value);
  const src = text(raw.src);
  const width = number(raw.width);
  const height = number(raw.height);

  if (src === null || width === null || height === null || width <= 0 || height <= 0) return null;

  const focal = bag(raw.focal);

  return {
    src,
    srcset: text(raw.srcset) ?? "",
    width,
    height,
    alt: text(raw.alt) ?? "",
    focal: { x: percent(focal.x) ?? 50, y: percent(focal.y) ?? 50 },
  };
}

/** The CSS object-position for a picture's focal point. */
export function focalPosition(img: Pick<SectionImage, "focal">): string {
  return `${img.focal.x}% ${img.focal.y}%`;
}

function link(value: unknown, fallbackText: string | null = null): SectionLink | null {
  const raw = bag(value);
  const href = safeHref(raw.href);
  return href === null ? null : { text: text(raw.text) ?? fallbackText, href };
}

export function rituals(settings: unknown): Rituals {
  const raw = bag(settings);

  const cards = list(raw.cards)
    .map((card): RitualCard | null => {
      const c = bag(card);
      const title = text(c.title);
      const href = safeHref(c.href);
      return title === null || href === null ? null : { title, line: text(c.line), image: image(c.image), href };
    })
    .filter((card): card is RitualCard => card !== null)
    .slice(0, 6);

  const sectionLink = link(raw.link);

  return {
    eyebrow: text(raw.eyebrow),
    title: text(raw.title),
    // A link with no words has nothing to say: left out.
    link: sectionLink && sectionLink.text ? sectionLink : null,
    cards,
  };
}

export function unboxing(settings: unknown): Unboxing {
  const raw = bag(settings);
  return { eyebrow: text(raw.eyebrow), title: text(raw.title), text: text(raw.text), closed: image(raw.closed), opened: image(raw.opened) };
}

function dotProduct(value: unknown): DotProduct | null {
  const raw = bag(value);
  const id = number(raw.id);
  const slug = text(raw.slug);
  const name = text(raw.name);
  const price = number(raw.price);

  if (id === null || slug === null || name === null || price === null) return null;

  const sale = number(raw.sale_price);

  return {
    id,
    slug,
    name,
    price,
    sale_price: sale,
    effective_price: number(raw.effective_price) ?? price,
    image: safeHref(raw.image),
    in_stock: raw.in_stock === true,
    has_variants: raw.has_variants === true,
  };
}

export function shopTable(settings: unknown): ShopTable {
  const raw = bag(settings);

  const dots = list(raw.dots)
    .map((dot): TableDot | null => {
      const d = bag(dot);
      const product = dotProduct(d.product);
      const x = percent(d.x);
      const y = percent(d.y);
      return product === null || x === null || y === null ? null : { x, y, mobile_x: percent(d.mobile_x), mobile_y: percent(d.mobile_y), product };
    })
    .filter((dot): dot is TableDot => dot !== null)
    .slice(0, 5);

  return { eyebrow: text(raw.eyebrow), title: text(raw.title), desktop: image(raw.desktop), mobile: image(raw.mobile), dots };
}

export function giftFinderBand(settings: unknown): GiftFinderBand {
  const raw = bag(settings);
  return { eyebrow: text(raw.eyebrow), title: text(raw.title), text: text(raw.text), button_text: text(raw.button_text) };
}

export function corporateBand(settings: unknown): CorporateBand {
  const raw = bag(settings);
  const buttonText = text(raw.button_text);
  const sectionLink = link(raw.link, buttonText);

  return {
    eyebrow: text(raw.eyebrow),
    title: text(raw.title),
    text: text(raw.text),
    button_text: buttonText,
    // A button needs both words and somewhere to go.
    link: sectionLink && sectionLink.text ? sectionLink : null,
    image: image(raw.image),
  };
}

export function reviews(settings: unknown): Reviews {
  const raw = bag(settings);

  const items = list(raw.items)
    .map((item): Review | null => {
      const r = bag(item);
      const id = number(r.id);
      const quote = text(r.quote);
      const name = text(r.customer_name);
      const rating = number(r.rating);
      return id === null || quote === null || name === null
        ? null
        : { id, customer_name: name, photo_url: safeHref(r.photo_url), quote, rating: rating !== null && rating >= 1 && rating <= 5 ? rating : null };
    })
    .filter((item): item is Review => item !== null)
    .slice(0, 6);

  return { eyebrow: text(raw.eyebrow), title: text(raw.title), items };
}

// ---- Whether a section has anything to show

export const hasRituals = (s: Rituals) => s.cards.length > 0;
export const hasUnboxing = (s: Unboxing) => s.closed !== null || s.opened !== null;
export const hasShopTable = (s: ShopTable) => s.desktop !== null && s.dots.length > 0;
export const hasCorporate = (s: CorporateBand) => s.title !== null || s.text !== null;
export const hasReviews = (s: Reviews) => s.items.length > 0;

// ---- Shop the table: where a dot sits on a phone

/**
 * Where a point of a picture ends up inside a box the picture covers (object-fit: cover, positioned at the focal point), in % of the box.
 * Null when the point is cut off.
 */
export function pointInCover(
  point: { x: number; y: number },
  picture: { width: number; height: number; focal: { x: number; y: number } },
  box: { width: number; height: number },
): { x: number; y: number } | null {
  const scale = Math.max(box.width / picture.width, box.height / picture.height);
  const shownW = box.width / (picture.width * scale);
  const shownH = box.height / (picture.height * scale);
  const left = (1 - shownW) * (picture.focal.x / 100);
  const top = (1 - shownH) * (picture.focal.y / 100);
  const x = ((point.x / 100 - left) / shownW) * 100;
  const y = ((point.y / 100 - top) / shownH) * 100;

  if (x < 0 || x > 100 || y < 0 || y > 100) return null;
  return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
}

/** The phone's box is 4:5. */
export const PHONE_BOX = { width: 4, height: 5 };

/**
 * A dot's place on the phone picture: its own phone position when the admin set one; else, with a phone picture, the wide position as it is; else
 * (the wide picture cut to 4:5 at its focal point) the wide position moved to where that point now sits, or null when it is cut off.
 */
export function phoneDot(dot: TableDot, table: Pick<ShopTable, "desktop" | "mobile">): { x: number; y: number } | null {
  if (dot.mobile_x !== null || dot.mobile_y !== null) return { x: dot.mobile_x ?? dot.x, y: dot.mobile_y ?? dot.y };
  if (table.mobile !== null || table.desktop === null) return { x: dot.x, y: dot.y };
  return pointInCover(dot, table.desktop, PHONE_BOX);
}

// ---- Gift finder band

export const GIFT_WHO = ["Parents", "Partner", "Friend", "Boss or team", "Newlyweds"] as const;
export const GIFT_OCCASIONS = ["Eid", "Wedding", "Birthday", "Housewarming", "Just because"] as const;

/** The budget choices: the same ranges as "Gift by budget" and the shop's price filter. */
export const GIFT_BUDGETS = PRICE_RANGES.map((range) => ({
  label: range.tile,
  value: `${range.min ?? 0}-${range.max ?? ""}`.replace(/-$/, "-plus"),
  min: range.min as number | undefined,
  max: range.max as number | undefined,
}));

/** The gift finder page with what was chosen (each answer only when there is one). */
export function giftFinderHref(choice: { who?: string | null; occasion?: string | null; budget?: string | null }): string {
  const params = new URLSearchParams();
  if (choice.who) params.set("who", choice.who);
  if (choice.occasion) params.set("occasion", choice.occasion);
  if (choice.budget) params.set("budget", choice.budget);
  const query = params.toString();
  return query ? `/gift-finder?${query}` : "/gift-finder";
}
