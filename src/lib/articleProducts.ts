// Products named in an article: the links to /product/<slug> in its text become a "Shop this article" section and, optionally, small cards inside the text.
// Plain rules on the article's HTML and on products (no browser, no API), so they can be tested. Nothing here makes up a price, a stock level or a name:
// those come from the API.

/** At most this many products are shown for one article. */
export const ARTICLE_PRODUCT_CAP = 8;

/** The marker on our own blocks (the section and the inline cards): links inside them are never read as the author's. */
export const SHOP_BLOCK_ATTRIBUTE = "data-shop-this-article";

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/**
 * The product slug a link points to, or null. Accepts /product/<slug> (relative, or with the shop's own domain, with or without www), with a query string,
 * a #fragment or a trailing slash, and the older /product?slug=<slug>. Anything else (other pages, other sites, anchors, mailto:) is null.
 */
export function productSlugFromHref(href: string | null | undefined, siteHost?: string): string | null {
  const text = (href ?? "").trim();
  if (text === "" || text.startsWith("#")) return null;

  let path = text;

  if (/^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith("//")) {
    let url: URL;
    try {
      url = new URL(text.startsWith("//") ? `https:${text}` : text);
    } catch {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;

    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    const own = (siteHost ?? "").replace(/^www\./i, "").toLowerCase();
    if (own === "" || host !== own) return null;
    path = `${url.pathname}${url.search}`;
  }

  const [beforeHash] = path.split("#");
  const [route, query = ""] = beforeHash.split("?");
  const clean = route.replace(/\/+$/, "");

  const fromPath = clean.match(/^\/product\/([^/]+)$/i);
  if (fromPath) {
    let slug: string;
    try {
      slug = decodeURIComponent(fromPath[1]).toLowerCase();
    } catch {
      return null;
    }
    return SLUG.test(slug) ? slug : null;
  }

  if (/^\/product$/i.test(clean)) {
    const slug = new URLSearchParams(query).get("slug")?.trim().toLowerCase() ?? "";
    return SLUG.test(slug) ? slug : null;
  }

  return null;
}

const TAG = /<(\/?)([a-z][a-z0-9]*)\b([^>]*?)(\/?)>/gi;
const VOID = new Set(["br", "hr", "img", "input", "meta", "link", "wbr", "col", "source"]);

/** The href of each <a> in the HTML, in order, with where it starts: only links outside our own marked blocks. */
function linksOf(html: string): { href: string; at: number }[] {
  const links: { href: string; at: number }[] = [];
  const own: string[] = []; // open tags that carry the marker, so the links inside them are skipped
  const stack: { tag: string; marked: boolean }[] = [];
  TAG.lastIndex = 0;

  for (let match = TAG.exec(html); match !== null; match = TAG.exec(html)) {
    const [, closing, rawTag, attributes, selfClosing] = match;
    const tag = rawTag.toLowerCase();

    if (closing) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === tag) {
          if (stack[i].marked) own.pop();
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (tag === "a" && own.length === 0) {
      const href = attributes.match(/\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (href) links.push({ href: decodeEntities(href[1] ?? href[2] ?? ""), at: match.index });
    }

    if (!VOID.has(tag) && !selfClosing) {
      const marked = attributes.includes(SHOP_BLOCK_ATTRIBUTE);
      stack.push({ tag, marked });
      if (marked) own.push(tag);
    }
  }

  return links;
}

function decodeEntities(text: string): string {
  return text.replace(/&amp;/gi, "&").replace(/&#38;/g, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'");
}

/**
 * The products an article links to, each once, in the order they first appear, at most `cap`. Links inside the shop blocks themselves are ignored.
 */
export function extractProductSlugs(html: string | null | undefined, siteHost?: string, cap: number = ARTICLE_PRODUCT_CAP): string[] {
  const slugs: string[] = [];

  for (const { href } of linksOf(html ?? "")) {
    const slug = productSlugFromHref(href, siteHost);
    if (slug !== null && !slugs.includes(slug)) {
      slugs.push(slug);
      if (slugs.length >= cap) break;
    }
  }

  return slugs;
}

/** What a card needs to know about a product to decide whether to show it. */
export interface ShoppableProduct {
  is_active?: boolean | null;
  stock_quantity: number;
}

/** A product is shown only while it is active and in stock (an unknown or deleted product is simply not there). */
export function isShoppable(product: ShoppableProduct | null | undefined): boolean {
  return !!product && product.is_active !== false && product.stock_quantity > 0;
}

export interface CardSources<P> {
  /** The products as they were when the page was built, by slug. */
  baked: Record<string, P | undefined>;
  /** What the live API said, by slug: the product, or null when it is gone / not active. Absent until it has answered. */
  live: Record<string, P | null | undefined>;
  /** Slugs the live API could not be reached for (both tries failed). */
  failed: Record<string, boolean | undefined>;
  /** The wait for the live answers is over (all answered or the time ran out): what has not answered is shown as built. */
  settled: boolean;
}

export interface CardState<P> {
  /** Show this card at all. */
  show: boolean;
  /** The product to show (the live one when known, else the built one). */
  product: P | null;
  /** The price may be shown: the live one is in, or the wait is over / the API could not be reached. Until then it is a placeholder. */
  priceReady: boolean;
}

/**
 * One card's state. The live answer wins as soon as it is in (a product the live API says is gone, inactive or out of stock disappears); until then the built
 * product is shown with its price held back, and if the live API cannot be reached the built one is shown with its price.
 */
export function resolveCard<P extends ShoppableProduct>(slug: string, sources: CardSources<P>): CardState<P> {
  const live = sources.live[slug];

  if (live !== undefined) {
    return live !== null && isShoppable(live) ? { show: true, product: live, priceReady: true } : { show: false, product: null, priceReady: true };
  }

  const baked = sources.baked[slug];
  const fallback = sources.settled || sources.failed[slug] === true;

  if (!isShoppable(baked)) return { show: false, product: null, priceReady: fallback };

  return { show: true, product: baked as P, priceReady: fallback };
}

/** The products to show for an article, in the article's order, at most `cap`. */
export function visibleCards<P extends ShoppableProduct>(slugs: string[], sources: CardSources<P>, cap: number = ARTICLE_PRODUCT_CAP): { slug: string; state: CardState<P> }[] {
  const cards: { slug: string; state: CardState<P> }[] = [];

  for (const slug of slugs) {
    const state = resolveCard(slug, sources);
    if (state.show) cards.push({ slug, state });
    if (cards.length >= cap) break;
  }

  return cards;
}

// ---------------------------------------------------------------- inline cards: where they go

export interface Block {
  /** The block's tag (p, ul, h2, table ...), or null for text between blocks. */
  tag: string | null;
  html: string;
}

const BLOCKS = new Set(["p", "ul", "ol", "table", "blockquote", "h1", "h2", "h3", "h4", "h5", "h6", "div", "figure", "pre", "hr", "dl", "section", "aside"]);

/** The article's HTML as its top-level blocks, in order (text between them is kept as it is). Joining the blocks gives the HTML back exactly. */
export function splitBlocks(html: string): Block[] {
  const blocks: Block[] = [];
  let cursor = 0;
  let openTag: string | null = null;
  let depth = 0;
  let start = 0;
  TAG.lastIndex = 0;

  for (let match = TAG.exec(html); match !== null; match = TAG.exec(html)) {
    const [whole, closing, rawTag, , selfClosing] = match;
    const tag = rawTag.toLowerCase();

    if (openTag === null) {
      if (closing || !BLOCKS.has(tag)) continue;
      if (match.index > cursor) blocks.push({ tag: null, html: html.slice(cursor, match.index) });
      start = match.index;

      if (VOID.has(tag) || selfClosing) {
        blocks.push({ tag, html: whole });
        cursor = match.index + whole.length;
        continue;
      }

      openTag = tag;
      depth = 1;
      continue;
    }

    if (tag !== openTag || VOID.has(tag) || selfClosing) continue;

    if (closing) depth -= 1;
    else depth += 1;

    if (depth === 0) {
      const end = match.index + whole.length;
      blocks.push({ tag: openTag, html: html.slice(start, end) });
      cursor = end;
      openTag = null;
    }
  }

  if (cursor < html.length) blocks.push({ tag: openTag === null ? null : openTag, html: html.slice(cursor) });

  return blocks;
}

/** Which blocks mention each product, by the first link to it: the index of the top-level block that holds it. */
function firstMentionBlocks(blocks: Block[], siteHost?: string): Map<string, number> {
  const first = new Map<string, number>();

  blocks.forEach((block, index) => {
    if (block.tag === null) return;
    for (const { href } of linksOf(block.html)) {
      const slug = productSlugFromHref(href, siteHost);
      if (slug !== null && !first.has(slug)) first.set(slug, index);
    }
  });

  return first;
}

/** Cards are kept at least this many blocks apart, so a phone's reading is not a row of cards. (1 would already mean "not back to back".) */
export const MIN_BLOCKS_BETWEEN_CARDS = 2;

function tooClose(taken: Set<number>, at: number): boolean {
  for (const other of taken) if (Math.abs(other - at) <= MIN_BLOCKS_BETWEEN_CARDS) return true;

  return false;
}

const HEADINGS = new Set(["h1", "h2", "h3", "h4", "h5", "h6"]);

/**
 * Where each inline card goes: after the top-level block that FIRST mentions the product (so never inside a list, table, heading or quote: a link in a list
 * item puts the card after that whole list). One card per product. Never two cards back to back, and never straight after a heading: such a card moves to after
 * the next paragraph, or is left out when there is none. Returns the slug and the index of the block it goes after, in the article's order.
 */
export function planInlineCards(html: string, slugs: string[], siteHost?: string): { slug: string; after: number }[] {
  const blocks = splitBlocks(html);
  const mentions = firstMentionBlocks(blocks, siteHost);
  const taken = new Set<number>();
  const plan: { slug: string; after: number }[] = [];

  for (const slug of slugs) {
    // One card for a product, however many times it is asked for.
    if (plan.some((entry) => entry.slug === slug)) continue;

    let at = mentions.get(slug);
    if (at === undefined) continue;

    while (at !== undefined && (tooClose(taken, at) || HEADINGS.has(blocks[at].tag ?? "") || blocks[at].tag === null)) {
      let next: number | undefined;
      for (let i = at + 1; i < blocks.length; i += 1) {
        if (blocks[i].tag === "p") {
          next = i;
          break;
        }
      }
      at = next;
    }

    if (at === undefined) continue;

    taken.add(at);
    plan.push({ slug, after: at });
  }

  return plan.sort((a, b) => a.after - b.after);
}

/** The article's HTML with each card's HTML placed after its block. `cards` maps a slug to the card's markup. */
export function insertInlineCards(html: string, plan: { slug: string; after: number }[], cards: Record<string, string>): string {
  const blocks = splitBlocks(html);
  const after = new Map<number, string>();

  for (const { slug, after: index } of plan) {
    const card = cards[slug];
    if (card) after.set(index, `${after.get(index) ?? ""}${card}`);
  }

  return blocks.map((block, index) => `${block.html}${after.get(index) ?? ""}`).join("");
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
