import { extractProductSlugs } from "./articleProducts";
import { SITE_URL } from "./config";
import { addHeadingAnchors } from "./richHtml";
import { proseHtml } from "./prose";

/** The products an article links to (each once, in order, at most 8), read from the article's HTML exactly as the page renders it. */
export function articleProductSlugs(content: string | null | undefined): string[] {
  if (!content) return [];

  return extractProductSlugs(addHeadingAnchors(proseHtml(content)).html, new URL(SITE_URL).hostname);
}
