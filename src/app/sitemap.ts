import type { MetadataRoute } from "next";
import { getAllArticles, getAllProducts, getCategories, getPages, getProducts, getSitemapLandingPages } from "@/lib/api";
import { saleKind } from "@/lib/preorder";
import { SITE_URL } from "@/lib/config";
import { pathOf } from "@/lib/slugs";

// Required for output: "export" -- there's no server to compute this
// per-request, so it's generated once at build time like every other route.
export const dynamic = "force-static";

// Static-export compatible: this runs once at build time, same as
// generateStaticParams, and Next writes the result to sitemap.xml.
const STATIC_ROUTES = ["/", "/shop", "/special-prices", "/gift-finder", "/corporate-gifting", "/contact", "/faq", "/track-order", "/blog"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, categories, pages, articles, landingPages] = await Promise.all([
    getAllProducts().catch(() => []),
    getCategories().catch(() => []),
    getPages().catch(() => []),
    getAllArticles().catch(() => []),
    // Only the campaign pages whose "keep out of search" switch has been turned off.
    getSitemapLandingPages().catch(() => []),
  ]);

  // The pre-orders page is listed only while there is something to pre-order (an empty page is not worth a visitor or a crawler).
  const hasPreorders = await getProducts({ preorder: true, per_page: 24 })
    .then((result) => result.data.some((product) => saleKind(product) === "preorder"))
    .catch(() => false);

  const staticEntries: MetadataRoute.Sitemap = [...STATIC_ROUTES, ...(hasPreorders ? ["/pre-orders"] : [])].map((path) => ({
    url: new URL(path, SITE_URL).toString(),
    changeFrequency: path === "/" ? "daily" : "weekly",
    priority: path === "/" ? 1 : 0.6,
  }));

  const productEntries: MetadataRoute.Sitemap = products.map((product) => ({
    url: new URL(`/product/${product.slug}`, SITE_URL).toString(),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const categoryEntries: MetadataRoute.Sitemap = categories.map((category) => ({
    url: new URL(pathOf("category", category), SITE_URL).toString(),
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  const pageEntries: MetadataRoute.Sitemap = pages.map((page) => ({
    url: new URL(pathOf("page", page), SITE_URL).toString(),
    changeFrequency: "monthly",
    priority: 0.4,
  }));

  const articleEntries: MetadataRoute.Sitemap = articles.map((article) => ({
    url: new URL(`/blog/${article.slug}`, SITE_URL).toString(),
    changeFrequency: "monthly",
    priority: 0.5,
  }));

  const landingEntries: MetadataRoute.Sitemap = landingPages.map((page) => ({
    url: new URL(`/lp/${page.slug}`, SITE_URL).toString(),
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [...staticEntries, ...productEntries, ...categoryEntries, ...pageEntries, ...articleEntries, ...landingEntries];
}
