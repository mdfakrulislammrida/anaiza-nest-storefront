import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ApiError, getAllArticles, getArticle, getArticleProducts } from "@/lib/api";
import { articleProductSlugs } from "@/lib/articleSlugs";
import { articleJsonLd, breadcrumbJsonLd } from "@/lib/jsonld";
import BlogDetailClient from "@/components/BlogDetailClient";
import { siteDefaultShareImage } from "@/lib/defaultShare";
import { SITE_URL } from "@/lib/config";
import { pickShareImage, shareMetadata } from "@/lib/shareImage";
import NotFound from "@/app/not-found";
import { PLACEHOLDER_METADATA, PLACEHOLDER_SLUG, staticParamsOrPlaceholder } from "@/lib/placeholder";

// Static export needs every published article slug enumerated at build
// time. A slug that doesn't appear here (published after the last build)
// isn't 404 though -- public/.htaccess falls back to the client-only shell
// at /article for any /blog/<slug> request that doesn't match a file this
// generated.
export async function generateStaticParams() {
  return staticParamsOrPlaceholder(await getAllArticles());
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  if (slug === PLACEHOLDER_SLUG) return PLACEHOLDER_METADATA;
  const article = await getArticle(slug).catch(() => null);
  if (!article) return {};

  const title = article.seo?.meta_title || article.title;
  const description = article.seo?.meta_description ?? undefined;
  const image = pickShareImage([article.seo?.image, article.seo?.og_image, article.featured_image], await siteDefaultShareImage(), SITE_URL);

  return {
    title,
    description,
    alternates: { canonical: `/blog/${article.slug}` },
    ...shareMetadata({ title, description, url: `/blog/${article.slug}`, type: "article", publishedTime: article.published_at, image }),
  };
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  // The empty-catalogue placeholder: the calm not-found page, rendered into the HTML itself (noindex via generateMetadata).
  if (slug === PLACEHOLDER_SLUG) return <NotFound />;

  const article = await getArticle(slug).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) {
      notFound();
    }
    throw error;
  });

  // The products the article links to, as they are now (at build): they become "Shop this article" and the cards in the text in the static page.
  const products = await getArticleProducts(articleProductSlugs(article.content));

  const breadcrumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Blog", path: "/blog" },
    { name: article.title, path: `/blog/${article.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd(article)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <BlogDetailClient initialArticle={article} products={products} />
    </>
  );
}
