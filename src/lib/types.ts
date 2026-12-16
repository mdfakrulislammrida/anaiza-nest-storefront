export interface ImageMeta {
  url: string | null;
  width: number | null;
  height: number | null;
}

// The lightweight shape returned by the /categories list endpoint and
// nested inside a Product -- see CategoryDetail for the full category page.
export interface CategorySummary {
  id: number;
  name: string;
  slug: string;
  // The address on the shop, from the current slug (absent on an older API).
  path?: string;
  // Whether the admin lists it in the header's Categories menu (absent on an older API = yes).
  show_in_menu?: boolean;
  menu_order?: number;
  thumbnail: ImageMeta;
}

// One of the categories a product is listed in (Product.categories): the primary first. The API lists a product in a category as primary OR extra.
export interface ProductCategoryRef {
  id: number;
  slug: string;
  name: string;
  is_primary: boolean;
}

export interface CategoryFaq {
  id: number;
  question: string;
  answer: string;
}

// What the API says when a page was asked for by an address it used to have: where it lives now (always a 301 in the API's words).
export interface SlugRedirectHint {
  from: string;
  to: string;
  status: number;
}

export interface CategoryDetail {
  id: number;
  name: string;
  slug: string;
  // The page's address on the shop, from its current slug, and the addresses it used to have. Absent on an older API.
  path?: string;
  previous_slugs?: string[];
  // Present only when the address asked for was an old one (added by getCategory from the API's top-level `redirect`).
  redirect?: SlugRedirectHint | null;
  description: string | null;
  intro_text: string | null;
  seo_description: string | null;
  banner_desktop: ImageMeta;
  banner_mobile: ImageMeta & { auto_generated: boolean };
  thumbnail: ImageMeta;
  seo: {
    meta_title: string;
    meta_description: string | null;
    // The one shape every page answers with (title, description, image: a full https address or null). Absent on an older API.
    title?: string | null;
    description?: string | null;
    image?: string | null;
  };
  faqs?: CategoryFaq[];
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  logo_url: string | null;
}

export interface ProductTag {
  id: number;
  name: string;
  slug: string;
}

export interface ProductLabel {
  id: number;
  name: string;
  badge_color: string;
}

export interface ProductAttributeValue {
  id: number;
  attribute_name: string;
  value: string;
}

export interface ProductImage {
  id: number;
  url: string;
  url_400: string | null;
  url_800: string | null;
  width: number | null;
  height: number | null;
  alt_text: string | null;
  sort_order: number;
}

export interface ProductVariant {
  id: number;
  name: string;
  value: string;
  price: number | null;
  sale_price: number | null;
  effective_price: number;
  discount_percent: number | null;
  stock_quantity: number;
  // This option can only be pre-ordered (the product is a pre-order and this option has no stock). Absent on an older API.
  is_preorder?: boolean;
  sku: string;
  image: Pick<ProductImage, "id" | "url" | "url_400" | "url_800" | "width" | "height" | "alt_text"> | null;
}

export interface ProductFaq {
  id: number;
  question: string;
  answer: string;
}

export interface ProductVideo {
  url: string | null;
  file: string | null;
  poster: string | null;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductSeo {
  meta_title: string;
  meta_description: string | null;
  og_image: string | null;
  // The one shape every page answers with. Absent on an older API.
  title?: string | null;
  description?: string | null;
  image?: string | null;
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  short_description: string | null;
  summary: string | null;
  specifications: ProductSpec[];
  // What is in the box, one short line each; empty hides the section. Absent on an older API.
  box_contents?: string[];
  care_instructions?: string | null;
  // True only when the admin switched it on: the price then reads "৳1,450, gift box included".
  gift_box_included?: boolean;
  // From approved reviews only; the average is null (and the count 0) until there is one. Absent on an older API.
  rating_count?: number;
  rating_average?: number | null;
  gtin: string | null;
  mpn: string | null;
  seo?: ProductSeo;
  price: number;
  sale_price: number | null;
  effective_price: number;
  discount_percent: number | null;
  stock_quantity: number;
  sku: string;
  is_new: boolean;
  is_featured: boolean;
  is_active: boolean;
  // Pre-order: on while the product has no stock and the shop takes orders for it before it arrives (cash on delivery). The date is "expected around"
  // (a guess, not a promise); remaining is how many more can be pre-ordered (null = no limit). All absent on an older API.
  is_preorder?: boolean;
  preorder_expected_date?: string | null;
  preorder_note?: string | null;
  preorder_remaining?: number | null;
  // The PRIMARY category: breadcrumb, structured data, the card, and item_category in the data layer. Never replaced by `categories`.
  category: CategorySummary;
  // Every category the product is listed in, primary first (absent on an older API: then the product is in `category` only). Category pages and counts come
  // from the API (/products?category=), which already counts a product once in each; nothing here is filtered by it in the browser.
  categories?: ProductCategoryRef[];
  brand: Brand | null;
  images: ProductImage[];
  video?: ProductVideo;
  variants?: ProductVariant[];
  tags?: ProductTag[];
  labels?: ProductLabel[];
  attribute_values?: ProductAttributeValue[];
  faqs?: ProductFaq[];
}

export interface PaginationLinks {
  first: string | null;
  last: string | null;
  prev: string | null;
  next: string | null;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface ProductListResponse {
  data: Product[];
  links: PaginationLinks;
  meta: PaginationMeta;
}

export type ProductSort = "relevant" | "newest" | "price_asc" | "price_desc";

export interface ProductListParams {
  category?: string;
  brand?: string;
  tag?: string;
  search?: string;
  is_new?: boolean;
  is_featured?: boolean;
  on_sale?: boolean;
  // Only the pre-order products.
  preorder?: boolean;
  min_price?: number;
  max_price?: number;
  sort?: ProductSort;
  page?: number;
  per_page?: number;
}

export type PaymentMethod = "cod" | "bkash" | "nagad" | "rocket";

export interface OrderItemPayload {
  product_id: number;
  quantity: number;
  variant_id?: number | null;
}

export interface CreateOrderPayload {
  // The quiet bot trap (lib/formGuard.ts).
  hp_field?: string;
  form_rendered_at?: number;
  // The landing page (its slug) the order was placed from, and the ad click ids kept with the UTM parameters.
  landing_page?: string;
  fbclid?: string;
  gclid?: string;
  ttclid?: string;
  // Meta's browser cookies and the visitor's hashed id, so the shop's own Purchase is matched to the same person as the browser's. Only with marketing consent.
  fbp?: string;
  fbc?: string;
  external_id?: string;
  // OpenAI Ads: the ad click and browser reference (only with marketing consent) and the page the order was placed from.
  oppref?: string;
  obref?: string;
  source_url?: string;
  customer_name: string;
  customer_email?: string | null;
  customer_phone: string;
  customer_address: string;
  division: string;
  district: string;
  thana: string;
  payment_method: PaymentMethod;
  gift_note?: string | null;
  // A gift: free, and it never changes the price. The message is up to 200 characters.
  is_gift?: boolean;
  gift_message?: string | null;
  // Wallet payments only: the number paid from and the transaction ID, checked by hand by the shop.
  payment_sender_number?: string;
  payment_trx_id?: string;
  // Whether the visitor allowed marketing cookies when they ordered. In opt-in cookie mode the server only
  // sends the sale to Meta and TikTok when this is true.
  marketing_consent?: boolean;
  // A coupon code (the server checks it again), this browser's cart-recovery session, and the token from a reminder's link.
  coupon_code?: string;
  checkout_session?: string;
  recovery_token?: string;
  items: OrderItemPayload[];
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
}

export interface OrderCustomer {
  id: number;
  name: string;
  email: string | null;
  phone: string;
  address: string;
  division: string;
  district: string;
  thana: string;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  price: number;
  variant_name: string | null;
  variant_value: string | null;
  sku: string | null;
  // The product's category name, kept in the browser when the order is placed (the API does not send it), for the purchase event's items.
  category?: string | null;
}

export interface Order {
  id: number;
  status: string;
  payment_method: PaymentMethod;
  // cod, awaiting_verification, verified or failed. Absent on an older API.
  payment_status?: string;
  // Set by the shop when the order ships; null until then. Absent on an older API.
  courier_name?: string | null;
  tracking_number?: string | null;
  // The courier's own tracking page (when the shop has set one up), and a plain sentence about where the parcel is.
  tracking_url?: string | null;
  delivery_update?: string | null;
  // A signed link to this order's invoice PDF (valid for seven days). Absent on an older API.
  invoice_url?: string | null;
  subtotal: number;
  delivery_fee: number;
  // What a coupon took off, and its code (absent on an older API, zero and null when none was used).
  discount_amount?: number;
  coupon_code?: string | null;
  total: number;
  gift_note: string | null;
  // Absent on an older API.
  is_gift?: boolean;
  gift_message?: string | null;
  // A pre-order: paid on delivery, with the date the customer was told when they ordered. Absent on an older API.
  is_preorder?: boolean;
  preorder_expected_date?: string | null;
  preorder_note?: string | null;
  created_at: string;
  customer: OrderCustomer;
  items: OrderItem[];
}

export interface ApiValidationError {
  message: string;
  errors: Record<string, string[]>;
}

export interface Page {
  id: number;
  title: string;
  slug: string;
  content: string | null;
  // The page's address, the addresses it used to have, and (only when asked for by an old one) where it lives now. Absent on an older API.
  path?: string;
  previous_slugs?: string[];
  redirect?: SlugRedirectHint | null;
  seo?: ProductSeo;
}

export interface Article {
  id: number;
  title: string;
  slug: string;
  content: string | null;
  featured_image: string | null;
  author: { name: string | null; bio: string | null };
  published_at: string | null;
  updated_at: string;
  seo?: ProductSeo;
}

export interface ArticleListResponse {
  data: Article[];
  links: PaginationLinks;
  meta: PaginationMeta;
}

// One picture of a slide: the shop's WebP copy and its size (size is null on pictures uploaded before conversion existed).
export interface BannerPicture {
  url: string | null;
  width: number | null;
  height: number | null;
}

export interface Banner {
  id: number;
  image_url: string;
  headline: string | null;
  subtext: string | null;
  link: string | null;
  // Absent on an API that predates the slider.
  button_text?: string | null;
  sort_order: number;
  desktop?: BannerPicture & { url_1280: string | null; url_640: string | null };
  mobile?: (BannerPicture & { auto_generated: boolean }) | null;
}

export interface BannerSliderSettings {
  autoplay: boolean;
  interval_seconds: number;
}

// The homepage slider as the API sends it: the live slides (five at most) and how to move through them.
export interface BannerSlider {
  slides: Banner[];
  settings: BannerSliderSettings;
}

export type HomepageSectionType =
  | "hero_banner"
  | "hot_deals"
  | "bestsellers"
  | "new_arrivals"
  | "newsletter"
  | "occasions"
  | "why_us"
  | "custom_html"
  // The newer sections (their content is in `settings`).
  | "rituals"
  | "unboxing"
  | "shop_table"
  | "gift_finder"
  | "corporate"
  | "testimonials";

// Shop by occasion: the API sends only tiles that are switched on and have somewhere to go.
export interface OccasionTile {
  label: string;
  image: string | null;
  href: string;
  // What the tile points at: category, page, gift_finder or custom. For a category or page, its current slug and its address (the same as href).
  kind?: string;
  slug?: string | null;
  path?: string | null;
}

// Why Anaiza Nest: a line, with an optional short title. Up to five.
export interface WhyUsReason {
  title: string | null;
  line: string;
}

export interface HomepageSection {
  id: number;
  type: HomepageSectionType;
  position: number;
  custom_title: string | null;
  // Editable subtitle for the built-in sections (absent on an older API).
  custom_subtitle?: string | null;
  custom_html: string | null;
  // Special prices (hot_deals) only: when the offer really ends. Null/absent means no countdown.
  deal_ends_at?: string | null;
  // Shop by occasion (occasions) and Why Anaiza Nest (why_us) only.
  tiles?: OccasionTile[] | null;
  reasons?: WhyUsReason[] | null;
  // The newer sections only: their wording, pictures, cards, dots or reviews. Read through src/lib/homeSections.ts, which checks every field.
  settings?: unknown;
}

export interface Faq {
  id: number;
  question: string;
  answer: string;
  sort_order: number;
}

export interface NavLink {
  label: string;
  url: string;
  // Header items only: one level of sub-items (a dropdown on desktop, an accordion on phones).
  children?: NavLink[];
}

export interface FooterColumn {
  title: string;
  items: NavLink[];
}

// The cookie banner, as the admin set it up.
export interface CookieConsentSettings {
  enabled: boolean;
  mode: "notice" | "opt_in";
  banner_text: string;
  privacy_url: string | null;
  privacy_label: string;
  labels: { accept: string; reject: string; customize: string; save: string };
}

export interface SocialLink {
  platform: string;
  url: string;
}

export interface DayRange {
  min: number;
  max: number;
}

// Editable in the admin (Site Settings > Delivery & returns); drives the
// checkout fee, every place that quotes delivery/returns, and the product schema.
export interface StorePolicy {
  free_delivery_threshold: number;
  delivery_fee_dhaka: number;
  delivery_fee_outside_dhaka: number;
  delivery_days_dhaka: DayRange;
  delivery_days_outside_dhaka: DayRange;
  return_window_days: number;
  // Which addresses count as Dhaka city (the lower fee, free delivery over the threshold, the shorter time); absent on an older API.
  dhaka_city?: {
    division: string;
    district: string;
    thanas: string[];
    outside_upazilas: string[];
  };
}

// One picture of the homepage hero (Site Settings > Homepage pictures): the largest copy, a srcset of all of them, and the size
// of the largest. Absolute URLs.
export interface HomepagePictureSet {
  src: string;
  srcset: string;
  width: number;
  height: number;
}

export interface HomepageImages {
  hero: { desktop: HomepagePictureSet | null; mobile: HomepagePictureSet | null; alt: string };
  hot_deals_tile: { image: HomepagePictureSet | null; alt: string };
  new_arrivals_tile: { image: HomepagePictureSet | null; alt: string };
}

// Admin-written homepage wording (Site Settings > Homepage wording); each field is null when blank.
export interface HomepageWording {
  hero_badge: string | null;
  hero_title: string | null;
  hero_text: string | null;
  hot_deals_tile_text: string | null;
  new_arrivals_tile_text: string | null;
  newsletter_headline: string | null;
  newsletter_text: string | null;
  // The pictures behind the hero panel and its tiles; absent on an older API (no pictures).
  images?: HomepageImages;
}

export interface SiteSetting {
  site_name: string;
  logo_url: string | null;
  // Brand kit logo masters; each is null until uploaded (fall back to logo_url, then the name).
  logo_navy?: string | null;
  logo_ivory?: string | null;
  monogram?: string | null;
  logo_mono?: string | null;
  // The picture shown when a page with none of its own is shared. Null until uploaded in the admin.
  default_share_image?: string | null;
  // The line under the logo; null when the admin cleared it.
  tagline?: string | null;
  low_stock_threshold?: number;
  // One line of proof under the home page's trust strip, typed by the owner (for example about the group's years in trade).
  // Absent or empty: nothing is shown. Needs a Site settings field in the API; an API without it simply sends none.
  home_proof_line?: string | null;
  // The intro on /corporate-gifting; null means the built-in sentence.
  corporate_intro?: string | null;
  // False when the admin has switched cash on delivery off in Payment Settings.
  cod_enabled?: boolean;
  // Which "continue with" providers the admin has switched on (and given credentials). Absent on an older API = none.
  social_login?: { google: boolean; facebook: boolean };
  // The WhatsApp bubble and every chat link. The number is the contact phone when no WhatsApp number is set. Absent on an
  // older API (the contact phone is then used, and the bubble stays on).
  whatsapp?: {
    number: string | null;
    message: string;
    show_bubble: boolean;
    hidden_paths: string[];
  };
  contact_phone: string | null;
  contact_email: string | null;
  address: string | null;
  promo_text: string;
  // Master switch for the header's Categories menu (absent on an older API = on).
  show_categories_menu?: boolean;
  // True when every menu category is listed under the Shop item (the API has already put them there).
  nav_auto_categories?: boolean;
  nav_links: NavLink[];
  footer_about: string;
  // Up to three titled link columns; absent on an older API, which sends footer_links instead.
  footer_columns?: FooterColumn[];
  footer_links: NavLink[];
  social_links: SocialLink[];
  footer_copyright_text: string;
  brand_description: string | null;
  // Absent on an older API, in which case the neutral defaults apply.
  homepage?: HomepageWording;
  policy: StorePolicy;
}

export interface MarketingSetting {
  gtm_container_id: string | null;
  meta_pixel_id: string | null;
  ga4_id: string | null;
  tiktok_pixel_id: string | null;
}

export interface PaymentSetting {
  bkash_number: string | null;
  nagad_number: string | null;
  rocket_number: string | null;
  cod_enabled: boolean;
  // The admin's steps per wallet (HTML with {{amount}} and {{number}}) and an optional logo URL.
  // Absent on an older API.
  bkash_instructions?: string;
  nagad_instructions?: string;
  rocket_instructions?: string;
  bkash_logo?: string | null;
  nagad_logo?: string | null;
  rocket_logo?: string | null;
}

// An approved review, as the API serves it.
export interface Review {
  id: number;
  name: string;
  rating: number;
  title: string | null;
  body: string;
  photos: { url: string; thumb: string }[];
  verified_purchase: boolean;
  admin_reply: string | null;
  created_at: string | null;
}

export interface ReviewsPage {
  data: Review[];
  summary: { rating_count: number; rating_average: number | null };
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

// ---- Landing pages (/lp/<slug>), built in the admin. The API sends each block already resolved.

export type LandingButtonTarget = "products" | "order" | "url";

export type LandingBlock =
  | { key: string; type: "hero"; headline: string | null; subline: string | null; image_desktop: string | null; image_mobile: string | null; button_text: string | null; button_target: LandingButtonTarget; button_url: string | null }
  | { key: string; type: "rich_text"; html: string }
  | { key: string; type: "custom_html"; html: string; scope_class: string; scripts: boolean }
  | { key: string; type: "products"; heading: string | null; layout: "grid" | "list"; show_price: boolean; show_button: boolean; picker: boolean; products: Product[] }
  | { key: string; type: "benefits"; heading: string | null; items: { icon: string; text: string }[] }
  | { key: string; type: "faq"; heading: string | null; items: { id: number; question: string; answer: string }[] }
  | { key: string; type: "reviews"; heading: string | null; summary: { rating_count: number; rating_average: number | null }; items: (Review & { product_name: string | null })[] }
  | { key: string; type: "order_form"; heading: string | null; intro: string | null }
  | { key: string; type: "countdown"; label: string | null; ends_at: string };

export interface LandingPage {
  id: number;
  title: string;
  slug: string;
  // live: open. ended: its time has passed (no blocks are sent). preview: a draft opened with the admin's link.
  state: "live" | "ended" | "preview";
  layout: "focus" | "normal";
  publish_until: string | null;
  seo: { title: string; description: string | null; og_image: string | null; image?: string | null; noindex: boolean; canonical: string | null };
  blocks: LandingBlock[];
}

export interface LandingPageListItem {
  id: number;
  slug: string;
  title: string;
  noindex: boolean;
  updated_at: string | null;
}

export interface CorporateEnquiryPayload {
  name: string;
  company: string;
  phone: string;
  email: string;
  quantity: number;
  needed_by?: string | null;
  products_of_interest?: string | null;
  message?: string | null;
  // Honeypot: always empty from a real visitor.
  website?: string;
}

export interface ContactSubmissionPayload {
  name: string;
  phone: string;
  message: string;
  // The quiet bot trap (lib/formGuard.ts).
  hp_field?: string;
  form_rendered_at?: number;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  city: string;
  postal_code: string;
  hp_field?: string;
  form_rendered_at?: number;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthCustomer {
  id: number;
  name: string;
  email: string;
  phone: string;
}

export interface AuthResponse {
  customer: AuthCustomer;
  token: string;
}

export interface Testimonial {
  id: number;
  customer_name: string;
  photo_url: string | null;
  quote: string;
  rating: number;
  is_featured: boolean;
}

export type PopupTrigger = "delay" | "scroll" | "exit_intent";

export type PopupPage = "all" | "home" | "shop" | "product" | "category";

export interface PopupConfig {
  enabled: boolean;
  trigger: PopupTrigger;
  delay_seconds: number;
  pages: PopupPage[];
  image: string | null;
}

export interface PopupSettings {
  newsletter: PopupConfig;
  gift_finder: PopupConfig;
}
