import { API_BASE_URL } from "./config";
import { fetchJsonStrict } from "./buildFetch";
import { withCheckedPrices } from "./pricing";
import { saleKind } from "./preorder";
import type { FormProof } from "./formGuard";
import type { SlugRedirectEntry } from "./slugs";
import type { RecoveredCart } from "./cartRecovery";
import type { SessionPayload } from "./recovery";
import type { ShopEvent } from "./shopCounts";
import type {
  ApiValidationError,
  Article,
  ArticleListResponse,
  AuthCustomer,
  AuthResponse,
  Banner,
  BannerSlider,
  Brand,
  CategoryDetail,
  CategorySummary,
  ContactSubmissionPayload,
  CookieConsentSettings,
  ReviewsPage,
  CorporateEnquiryPayload,
  CreateOrderPayload,
  Faq,
  HomepageSection,
  LandingPage,
  LandingPageListItem,
  LoginPayload,
  MarketingSetting,
  Order,
  Page,
  PaymentSetting,
  PopupSettings,
  Product,
  ProductListParams,
  ProductListResponse,
  ProductTag,
  RegisterPayload,
  SiteSetting,
  SlugRedirectHint,
  Testimonial,
} from "./types";

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;

  constructor(message: string, status: number, errors?: Record<string, string[]>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

// Server-side code only runs at build time here (the site is a static export), so "production on the
// server" means "the build is reading the API". There, a failed read must stop the build -- see
// buildFetch.ts -- instead of letting a page's own .catch() turn it into an empty list. `next dev`
// stays forgiving.
const IS_BUILD = typeof window === "undefined" && process.env.NODE_ENV === "production";

function abortBuild(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `\n[anaiza-nest build] ${message}\n[anaiza-nest build] Stopping: this site is built from the API, so it is not built from a partial answer.\n`,
  );
  process.exit(1);
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();

  if (IS_BUILD && method === "GET") {
    try {
      return (await fetchJsonStrict(`${API_BASE_URL}${path}`, {
        ...init,
        headers: { Accept: "application/json", ...init?.headers },
      })) as T;
    } catch (error) {
      abortBuild(error);
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiValidationError | null;
    throw new ApiError(
      body?.message ?? `Request failed with status ${res.status}`,
      res.status,
      body?.errors,
    );
  }

  return res.json() as Promise<T>;
}

export async function getCategories(): Promise<CategorySummary[]> {
  const { data } = await apiFetch<{ data: CategorySummary[] }>("/categories");
  return data;
}

// By the current address, or one the category used to have: the API then answers with the category and a `redirect` hint (where it lives now).
export async function getCategory(slug: string): Promise<CategoryDetail> {
  const body = await apiFetch<{ data: CategoryDetail; redirect?: SlugRedirectHint | null }>(
    `/categories/${encodeURIComponent(slug)}`,
  );
  return { ...body.data, redirect: body.redirect ?? null };
}

export async function getBrands(): Promise<Brand[]> {
  const { data } = await apiFetch<{ data: Brand[] }>("/brands");
  return data;
}

export async function getTags(): Promise<ProductTag[]> {
  const { data } = await apiFetch<{ data: ProductTag[] }>("/tags");
  return data;
}

export async function getProducts(
  params: ProductListParams = {},
): Promise<ProductListResponse> {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.brand) query.set("brand", params.brand);
  if (params.tag) query.set("tag", params.tag);
  if (params.search) query.set("search", params.search);
  if (params.is_new) query.set("is_new", "1");
  if (params.is_featured) query.set("is_featured", "1");
  if (params.on_sale) query.set("on_sale", "1");
  if (params.preorder) query.set("preorder", "1");
  if (params.min_price !== undefined) query.set("min_price", String(params.min_price));
  if (params.max_price !== undefined) query.set("max_price", String(params.max_price));
  if (params.sort && params.sort !== "relevant") query.set("sort", params.sort);
  if (params.page) query.set("page", String(params.page));
  if (params.per_page) query.set("per_page", String(params.per_page));

  const qs = query.toString();
  const result = await apiFetch<ProductListResponse>(`/products${qs ? `?${qs}` : ""}`);
  return { ...result, data: result.data.map(withCheckedPrices) };
}

/**
 * Fetches every active product across all pages. Used by generateStaticParams
 * (product pages) and the sitemap, which both need the full slug list up
 * front rather than one page at a time.
 */
export async function getAllProducts(): Promise<Product[]> {
  const all: Product[] = [];
  let page = 1;
  let lastPage = 1;

  do {
    const res = await getProducts({ page, per_page: 100 });
    all.push(...res.data);
    lastPage = res.meta.last_page;
    page += 1;
  } while (page <= lastPage);

  return all;
}

export async function getArticles(params: { page?: number; per_page?: number } = {}): Promise<ArticleListResponse> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.per_page) query.set("per_page", String(params.per_page));

  const qs = query.toString();
  return apiFetch<ArticleListResponse>(`/articles${qs ? `?${qs}` : ""}`);
}

export async function getArticle(slug: string): Promise<Article> {
  const { data } = await apiFetch<{ data: Article }>(`/articles/${encodeURIComponent(slug)}`);
  return data;
}

/**
 * Fetches every published article across all pages. Used by
 * generateStaticParams (article pages) and the sitemap, which both need the
 * full slug list up front rather than one page at a time.
 */
export async function getAllArticles(): Promise<Article[]> {
  const all: Article[] = [];
  let page = 1;
  let lastPage = 1;

  do {
    const res = await getArticles({ page, per_page: 100 });
    all.push(...res.data);
    lastPage = res.meta.last_page;
    page += 1;
  } while (page <= lastPage);

  return all;
}

export interface HomeCatalog {
  hotDeals: Product[];
  bestsellers: Product[];
  newArrivals: Product[];
  // The pre-order products (only those that can still be pre-ordered).
  preorders: Product[];
}

/**
 * The three product lists the home page shows. Shared between the
 * build-time server fetch and the client's background refresh so both stay
 * in sync about what "home page content" means.
 */
export async function getHomeCatalog(): Promise<HomeCatalog> {
  const [hotDealsRes, featuredRes, newArrivalsRes, preordersRes] = await Promise.all([
    getProducts({ on_sale: true, per_page: 5 }),
    getProducts({ is_featured: true, per_page: 8 }),
    getProducts({ is_new: true, sort: "newest", per_page: 9 }),
    // An API that does not know the pre-order filter would answer with every product, so only what says it is a pre-order is kept; a failure is no row.
    getProducts({ preorder: true, per_page: 8 }).catch(() => null),
  ]);

  let bestsellers = featuredRes.data;
  if (bestsellers.length === 0) {
    bestsellers = (await getProducts({ sort: "newest", per_page: 8 })).data;
  }

  const preorders = (preordersRes?.data ?? []).filter((product) => saleKind(product) === "preorder");

  return { hotDeals: hotDealsRes.data, bestsellers, newArrivals: newArrivalsRes.data, preorders };
}

export async function getProduct(slug: string): Promise<Product> {
  const { data } = await apiFetch<{ data: Product }>(
    `/products/${encodeURIComponent(slug)}`,
  );
  return withCheckedPrices(data);
}

// The product as it is right now, for a page that was built earlier: the same call, told not to use any stored answer (the API already says
// no-cache; this makes sure no browser or proxy copy is ever used for a price). Used by the product page after it has loaded.
export async function getProductLive(slug: string): Promise<Product> {
  const { data } = await apiFetch<{ data: Product }>(`/products/${encodeURIComponent(slug)}`, { cache: "no-store" });
  return withCheckedPrices(data);
}

// The active products an article links to, as they are at build time, by slug. One pass over the product list (it holds only active products), shared by every
// article page of the build: a link to a product that is gone or switched off finds nothing here, and nothing is requested one by one (a failed request
// for a product that no longer exists must not stop the build).
let activeBySlug: Promise<Map<string, Product>> | null = null;

export async function getArticleProducts(slugs: string[]): Promise<Record<string, Product>> {
  if (slugs.length === 0) return {};

  activeBySlug ??= getAllProducts().then((all) => new Map(all.map((product) => [product.slug, product] as const)));
  const known = await activeBySlug;
  const found: Record<string, Product> = {};

  for (const slug of slugs) {
    const product = known.get(slug);
    if (product) found[slug] = product;
  }

  return found;
}

export async function getProductReviews(slug: string, page = 1): Promise<ReviewsPage> {
  return apiFetch<ReviewsPage>(`/products/${encodeURIComponent(slug)}/reviews?page=${page}`);
}

// A multipart form (the photos are files), so it is sent without the JSON content type. A signed-in customer's token
// lets the server find the order for them; anyone else gives an order number and phone number in the form.
export async function submitProductReview(slug: string, form: FormData, token?: string | null): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/products/${encodeURIComponent(slug)}/reviews`, {
    method: "POST",
    body: form,
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as ApiValidationError | null;
    throw new ApiError(body?.message ?? `Request failed with status ${res.status}`, res.status, body?.errors);
  }
}

export async function createOrder(payload: CreateOrderPayload): Promise<Order> {
  const { data } = await apiFetch<{ data: Order }>("/orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data;
}

// Where a visitor has got to, for cart recovery. Fire and forget: the answer is always empty, and a failure is never shown.
export async function reportCheckoutSession(payload: SessionPayload): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/checkout-sessions`, {
      method: "POST",
      keepalive: true,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    // Silent on purpose.
  }
}

export interface CouponPreview {
  valid: true;
  code: string;
  value_label: string;
  discount: number;
  subtotal: number;
  valid_until_text: string | null;
}

// What a code would take off this cart. A preview only: the server checks the code again when the order is placed.
export async function validateCoupon(body: {
  code: string;
  email?: string | null;
  phone?: string | null;
  items: { product_id: number; variant_id: number | null; quantity: number }[];
}): Promise<CouponPreview> {
  return apiFetch<CouponPreview>("/coupons/validate", { method: "POST", body: JSON.stringify(body) });
}

// A saved cart, for the link in a reminder.
export async function getRecoveredCart(token: string): Promise<RecoveredCart> {
  return apiFetch<RecoveredCart>(`/recover/${encodeURIComponent(token)}`);
}

// What a review link says: whether it is still good, and the name to start the review with.
export async function getReviewLink(
  slug: string,
  token: string,
): Promise<{ valid: boolean; name?: string | null; reason?: "ended" | "used" }> {
  return apiFetch(`/products/${encodeURIComponent(slug)}/review-link?token=${encodeURIComponent(token)}`);
}

// The landing pages that are open now: what the build makes a static page for.
export async function getLandingPages(): Promise<LandingPageListItem[]> {
  // An API that predates landing pages answers this address with 404. That is "none yet", not a broken build: the /lp shell
  // serves any page made once the API is updated.
  if (IS_BUILD) {
    const probe = await fetch(`${API_BASE_URL}/landing-pages`, { headers: { Accept: "application/json" } }).catch(() => null);
    if (probe?.status === 404) return [];
  }

  const { data } = await apiFetch<{ data: LandingPageListItem[] }>("/landing-pages");
  return data;
}

// The landing pages that asked to be found by search engines (they are left out of the sitemap otherwise).
export async function getSitemapLandingPages(): Promise<{ slug: string }[]> {
  const body = await apiFetch<{ landing_pages?: { slug: string }[] }>("/sitemap");
  return body.landing_pages ?? [];
}

// One landing page. A draft opens only with the admin's preview link (its token, passed through as it is).
export async function getLandingPage(slug: string, preview?: string | null): Promise<LandingPage> {
  const qs = preview ? `?preview=${encodeURIComponent(preview)}` : "";
  const { data } = await apiFetch<{ data: LandingPage }>(`/landing-pages/${encodeURIComponent(slug)}${qs}`);
  return data;
}

// A view (once per visitor session) or an add to cart on a landing page, for the admin's figures. Fire and forget.
export async function sendLandingEvent(slug: string, type: "view" | "add_to_cart"): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/landing-pages/${encodeURIComponent(slug)}/events`, {
      method: "POST",
      keepalive: true,
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    });
  } catch {
    // Counting is never worth showing an error for.
  }
}

// A product looked at, put in a cart, or a search, for the admin's own totals (see shopCounts.ts). Fire and forget, and nothing about the visitor is in it.
export async function sendShopEvent(event: ShopEvent): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/shop-events`, {
      method: "POST",
      keepalive: true,
      credentials: "omit",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch {
    // Counting is never worth showing an error for.
  }
}

export async function lookupOrder(orderId: string, phone: string): Promise<Order> {
  const query = new URLSearchParams({ order_id: orderId, phone });
  const { data } = await apiFetch<{ data: Order }>(`/orders/lookup?${query.toString()}`);
  return data;
}

export async function getPages(): Promise<Page[]> {
  const { data } = await apiFetch<{ data: Page[] }>("/pages");
  return data;
}

// Same as getCategory: an old address answers with the page and a `redirect` hint.
export async function getPage(slug: string): Promise<Page> {
  const body = await apiFetch<{ data: Page; redirect?: SlugRedirectHint | null }>(`/pages/${encodeURIComponent(slug)}`);
  return { ...body.data, redirect: body.redirect ?? null };
}

// Every address a category, page or landing page used to have, and where it is now (the sitemap data's `redirects`).
export async function getSlugRedirects(): Promise<SlugRedirectEntry[]> {
  const body = await apiFetch<{ redirects?: SlugRedirectEntry[] }>("/sitemap");
  return body.redirects ?? [];
}

export async function getBanners(): Promise<Banner[]> {
  const { data } = await apiFetch<{ data: Banner[] }>("/banners");
  return data;
}

// The homepage slider: the live slides and its settings. An API that predates the settings answers with slides only,
// which reads as autoplay off.
export async function getBannerSlider(): Promise<BannerSlider> {
  const body = await apiFetch<{ data: Banner[]; settings?: Partial<BannerSlider["settings"]> }>("/banners");

  return {
    slides: body.data,
    settings: {
      autoplay: body.settings?.autoplay === true,
      interval_seconds: body.settings?.interval_seconds ?? 7,
    },
  };
}

export async function getFaqs(): Promise<Faq[]> {
  const { data } = await apiFetch<{ data: Faq[] }>("/faqs");
  return data;
}

export async function getHomepageSections(): Promise<HomepageSection[]> {
  const { data } = await apiFetch<{ data: HomepageSection[] }>("/homepage-sections");
  return data;
}

export async function getSiteSettings(): Promise<SiteSetting> {
  const { data } = await apiFetch<{ data: SiteSetting }>("/site-settings");
  return data;
}

export async function getMarketingSettings(): Promise<MarketingSetting> {
  const { data } = await apiFetch<{ data: MarketingSetting }>("/marketing-settings");
  return data;
}

export async function getPaymentSettings(): Promise<PaymentSetting> {
  const { data } = await apiFetch<{ data: PaymentSetting }>("/payment-settings");
  return data;
}

export async function getCookieConsentSettings(): Promise<CookieConsentSettings> {
  const { data } = await apiFetch<{ data: CookieConsentSettings }>("/cookie-consent");
  return data;
}

export async function getPopupSettings(): Promise<PopupSettings> {
  const { data } = await apiFetch<{ data: PopupSettings }>("/popup-settings");
  return data;
}

export async function getTestimonials(featured = false): Promise<Testimonial[]> {
  const qs = featured ? "?featured=1" : "";
  const { data } = await apiFetch<{ data: Testimonial[] }>(`/testimonials${qs}`);
  return data;
}

export async function subscribeToNewsletter(email: string, proof: Partial<FormProof> = {}): Promise<void> {
  await apiFetch<{ message: string; email: string }>("/newsletter-subscribers", {
    method: "POST",
    body: JSON.stringify({ email, ...proof }),
  });
}

export async function submitContactForm(payload: ContactSubmissionPayload): Promise<void> {
  await apiFetch<{ message: string }>("/contact-submissions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitCorporateEnquiry(payload: CorporateEnquiryPayload): Promise<void> {
  await apiFetch<{ message: string }>("/corporate-enquiries", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function registerCustomer(payload: RegisterPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loginCustomer(payload: LoginPayload): Promise<AuthResponse> {
  return apiFetch<AuthResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Asks for a link to choose a new password. The answer is the same whether or not there is an account.
export async function requestPasswordReset(emailOrPhone: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email: emailOrPhone }),
  });
}

// Whether a reset link is still good, so the page can say so before anyone types.
export async function checkPasswordResetToken(token: string): Promise<{ valid: boolean }> {
  return apiFetch<{ valid: boolean }>(`/auth/reset-password/check?token=${encodeURIComponent(token)}`);
}

export async function resetPassword(payload: { token: string; password: string; password_confirmation: string }): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Trades the one-time code a social sign-in returns with for the sign-in token. The code works once, for five minutes.
// is_new is sent by an API that says whether this sign-in made the account; older ones leave it out.
export async function exchangeSocialCode(code: string): Promise<{ token: string; customer: AuthCustomer; is_new?: boolean }> {
  return apiFetch<{ token: string; customer: AuthCustomer; is_new?: boolean }>("/auth/social/exchange", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

// Ends this sign-in on the server too, so a copied token stops working. Best effort: signing out here never waits on it.
export async function logoutCustomer(token: string): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/auth/logout`, {
      method: "POST",
      keepalive: true,
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    });
  } catch {
    // The token is forgotten here either way.
  }
}

// Used to hydrate the customer profile after a social login redirect hands
// back only a bearer token (see /auth/callback).
export async function getCustomer(token: string): Promise<AuthCustomer> {
  return apiFetch<AuthCustomer>("/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

