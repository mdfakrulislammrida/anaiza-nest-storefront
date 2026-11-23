"use client";

import { useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import type { Article, Product } from "@/lib/types";
import ArticleProductSection from "@/components/ArticleProductSection";
import { articleInlineCardHtml } from "@/lib/articleCardHtml";
import { extractProductSlugs, insertInlineCards, planInlineCards, resolveCard, visibleCards } from "@/lib/articleProducts";
import { ARTICLE_INLINE_PRODUCT_CARDS, SITE_URL } from "@/lib/config";
import { formatDate, formatPrice } from "@/lib/format";
import { priceView } from "@/lib/pricing";
import { addHeadingAnchors } from "@/lib/richHtml";
import { proseHtml } from "@/lib/prose";
import { useArticleProducts } from "@/lib/useArticleProducts";

const SITE_HOST = new URL(SITE_URL).hostname;
const NO_PRODUCTS: Record<string, Product> = {};

// Shared by the statically-rendered server page and its client-side background-refresh wrapper, so both render identical markup.
// `products` are the products the article links to, as they were when the page was built (by slug): they make the "Shop this article" section and the
// small cards in the text part of the static page. After the page has loaded each is read again from the API (a price, a product that has sold out or been
// switched off), and the section and the cards follow it.
export default function BlogDetail({ article, products = NO_PRODUCTS }: { article: Article; products?: Record<string, Product> }) {
  // Anchor ids and the table of contents are computed from the body's <h2>s,
  // so they are in the static HTML and the jump links work without JavaScript.
  const prose = useMemo(() => (article.content ? addHeadingAnchors(proseHtml(article.content)) : null), [article.content]);
  const body = prose;

  const slugs = useMemo(() => extractProductSlugs(body?.html, SITE_HOST), [body?.html]);
  const sources = useArticleProducts(slugs, products);
  const bodyRef = useRef<HTMLDivElement>(null);

  // The cards in the text are part of the article's HTML (so they are in the static page): one for each product that is on sale as built, placed by
  // planInlineCards. It stays the same for the life of the page; what the live answers change is done to the elements themselves (below).
  const builtSources = useMemo(() => ({ baked: products, live: {}, failed: {}, settled: false }), [products]);
  const bodyHtml = useMemo(() => {
    if (!body) return null;
    if (!ARTICLE_INLINE_PRODUCT_CARDS) return body.html;

    const built = visibleCards(slugs, builtSources);
    if (built.length === 0) return body.html;

    const cards: Record<string, string> = {};
    for (const { slug, state } of built) {
      const product = state.product;
      if (!product) continue;
      const price = priceView(product.price, product.sale_price);
      cards[slug] = articleInlineCardHtml({
        slug,
        name: product.name,
        image: product.images?.[0] ?? null,
        priceText: formatPrice(price.current),
        oldPriceText: price.old !== null ? formatPrice(price.old) : null,
      });
    }

    return insertInlineCards(body.html, planInlineCards(body.html, built.map((card) => card.slug), SITE_HOST), cards);
  }, [body, slugs, builtSources]);

  // The live answers, written into the cards in the text: a card whose product is gone, off or sold out is removed; the others show their live price.
  useEffect(() => {
    const root = bodyRef.current;
    if (!root) return;

    root.querySelectorAll<HTMLElement>("[data-article-card]").forEach((element) => {
      const slug = element.dataset.articleCard ?? "";
      const state = resolveCard(slug, sources);

      if (!state.show || !state.product) {
        element.remove();
        return;
      }
      if (!state.priceReady) return;

      const price = priceView(state.product.price, state.product.sale_price);
      const current = element.querySelector<HTMLElement>("[data-card-price]");
      const old = element.querySelector<HTMLElement>("[data-card-old]");
      const name = element.querySelector<HTMLElement>("[data-card-name]");

      if (name) name.textContent = state.product.name;
      if (current) {
        current.textContent = formatPrice(price.current);
        current.classList.remove("invisible");
        current.removeAttribute("data-live-pending");
      }
      if (old) {
        old.textContent = price.old !== null ? formatPrice(price.old) : "";
        old.classList.remove("invisible");
        old.removeAttribute("data-live-pending");
      }
    });
  }, [bodyHtml, sources]);

  const shopCards = visibleCards(slugs, sources).map(({ slug, state }) => ({ slug, product: state.product as Product, priceReady: state.priceReady }));
  const authorName = article.author?.name;
  const authorBio = article.author?.bio;

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <span className="an-pour" aria-hidden="true" />
      <nav className="mb-6 text-caption text-stone">
        <Link href="/" className="hover:text-navy">
          Home
        </Link>
        <span className="mx-1.5">/</span>
        <Link href="/blog" className="hover:text-navy">
          Blog
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-charcoal">{article.title}</span>
      </nav>

      {article.published_at && (
        <p className="text-caption font-semibold text-stone">
          {formatDate(article.published_at)}
        </p>
      )}
      <h1 className="mt-2 font-serif text-charcoal text-h1">{article.title}</h1>

      <p className="mt-4 text-body text-stone">
        {authorName && (
          <>
            By <span className="font-medium text-charcoal">{authorName}</span>
            {" · "}
          </>
        )}
        Last updated <time dateTime={article.updated_at}>{formatDate(article.updated_at)}</time>
      </p>

      {article.featured_image && (
        <div className="relative mt-8 aspect-[16/9] overflow-hidden bg-linen">
          <Image
            src={article.featured_image}
            alt={article.title}
            fill
            sizes="(min-width: 768px) 768px, 100vw"
            className="object-cover"
            priority
          />
        </div>
      )}

      {body && body.toc.length >= 2 && (
        <nav aria-label="Table of contents" className="mt-8 rounded-btn border border-linen bg-linen p-6">
          <p className="text-caption font-semibold text-charcoal">In this article</p>
          <ol className="mt-4 list-decimal space-y-1.5 pl-6 text-body">
            {body.toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} className="text-navy hover:underline">
                  {item.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      {body && (
        <div
          ref={bodyRef}
          className="an-prose mt-8 "
          dangerouslySetInnerHTML={{ __html: bodyHtml ?? body.html }}
        />
      )}

      {/* Without JavaScript nothing would ever show a held-back price, so the built one is shown there. */}
      {(shopCards.length > 0 || slugs.length > 0) && (
        <noscript>
          <style>{"[data-live-pending]{visibility:visible!important}[data-live-skeleton]{display:none!important}"}</style>
        </noscript>
      )}

      <ArticleProductSection cards={shopCards} settled={sources.settled} listName="Shop this article" />

      {authorName && authorBio && (
        <aside className="mt-12 rounded-btn border border-linen p-6 text-body">
          <p className="text-caption font-semibold text-stone">About the author</p>
          <p className="mt-2 font-medium text-charcoal">{authorName}</p>
          <p className="mt-1 leading-relaxed text-charcoal/80">{authorBio}</p>
        </aside>
      )}

      <div className="mt-12 border-t border-linen pt-8">
        <Link href="/blog" className="text-body font-medium text-navy hover:underline">
          ← Back to Blog
        </Link>
      </div>
    </div>
  );
}
