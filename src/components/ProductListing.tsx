"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { getProducts } from "@/lib/api";
import { countSearch } from "@/lib/countShopEvent";
import { isPlainSearch } from "@/lib/shopCounts";
import { trackSearch, trackViewItemList } from "@/lib/tracking";
import ActiveFilterChips from "./ActiveFilterChips";
import FilterSheet from "./FilterSheet";
import ListBreadcrumb from "./ListBreadcrumb";
import PhoneListBar from "./PhoneListBar";
import ProductGrid from "./ProductGrid";
import PriceFilterPanel from "./PriceFilterPanel";
import SortDropdown from "./SortDropdown";
import EmptyState from "./EmptyState";
import type { ProductListParams, ProductListResponse, ProductSort } from "@/lib/types";
import { countOf } from "@/lib/cardTag";
import { activeFilterChips } from "@/lib/listFilters";
import { PRICE_RANGES } from "@/lib/priceRanges";

const VALID_SORTS: ProductSort[] = ["newest", "price_asc", "price_desc"];

export default function ProductListing({
  fixedParams,
  breadcrumbLabel,
  initialResult,
  emptyTitle,
  emptyText,
  emptyLink,
  showBreadcrumb = true,
}: {
  fixedParams?: Partial<ProductListParams>;
  breadcrumbLabel: string;
  // False when the page has already put "Home / Name" above its own title (a category page does).
  showBreadcrumb?: boolean;
  // What to say when the list has nothing in it (no filters applied), e.g. a new shop or no special prices.
  emptyTitle?: string;
  emptyText?: string;
  emptyLink?: { href: string; label: string };
  // First page (default sort, no filters) fetched at build time by the server
  // page -- the same data the static fallback already put in the HTML.
  initialResult?: ProductListResponse | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // fixedParams is a fresh object literal from the caller on every render
  // (e.g. {on_sale: true}), but its actual content never changes for a
  // given page — freeze it at first render so it's a stable effect input.
  const fixedParamsRef = useRef(fixedParams);

  const search = searchParams.get("search") ?? undefined;
  // A product page's tag chip opens the shop with ?tag=<slug>.
  const tag = searchParams.get("tag") ?? undefined;
  const minPrice = searchParams.get("min_price") ? Number(searchParams.get("min_price")) : undefined;
  const maxPrice = searchParams.get("max_price") ? Number(searchParams.get("max_price")) : undefined;
  const sortParam = searchParams.get("sort");
  const sort = VALID_SORTS.includes(sortParam as ProductSort) ? (sortParam as ProductSort) : undefined;
  const currentPage = Number(searchParams.get("page") ?? "1") || 1;

  // GA4's search: once for each term the shop page is opened with or changed to.
  useEffect(() => {
    if (search) trackSearch(search);
  }, [search]);

  const [result, setResult] = useState<ProductListResponse | null>(initialResult ?? null);
  const [loading, setLoading] = useState(!initialResult);
  const [failed, setFailed] = useState(false);

  // The build-time data only describes the unfiltered first page, so it can
  // stand in for the first fetch only when the URL asks for exactly that.
  const isDefaultView =
    !search && !tag && minPrice === undefined && maxPrice === undefined && !sort && currentPage === 1;
  const refreshQuietlyOnce = useRef(Boolean(initialResult));

  useEffect(() => {
    let cancelled = false;
    // First run with build-time data on the default view: refresh in the
    // background without dimming a grid that is already correct on screen.
    const quiet = refreshQuietlyOnce.current && isDefaultView;
    refreshQuietlyOnce.current = false;
    if (!quiet) setLoading(true);

    getProducts({
      ...fixedParamsRef.current,
      search,
      tag,
      min_price: minPrice,
      max_price: maxPrice,
      sort,
      page: currentPage,
      per_page: 24,
    })
      .then((res) => {
        if (!cancelled) {
          setResult(res);
          setFailed(false);
          trackViewItemList(res.data, breadcrumbLabel);
          if (search && isPlainSearch({ search, tag, minPrice, maxPrice, page: currentPage, fixed: fixedParamsRef.current !== undefined })) {
            countSearch(search, res.meta.total);
          }
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled && !quiet) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // isDefaultView is derived from the same params already listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, tag, minPrice, maxPrice, sort, currentPage, breadcrumbLabel]);

  const buildHref = (overrides: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    const next: Record<string, string | number | undefined> = {
      search,
      tag,
      min_price: minPrice,
      max_price: maxPrice,
      sort: sortParam ?? undefined,
      page: undefined,
      ...overrides,
    };
    for (const [key, value] of Object.entries(next)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  const products = result?.data ?? [];
  const meta = result?.meta;
  const showSkeleton = loading && !result;
  const filtersActive = Boolean(search) || Boolean(tag) || minPrice !== undefined || maxPrice !== undefined;
  // The tag's name as the products carry it, else its slug read as words ("eid-gift" is "eid gift").
  const tagName = tag ? (products.flatMap((product) => product.tags ?? []).find((item) => item.slug === tag)?.name ?? tag.replace(/-/g, " ")) : null;

  // The phone's Filter button and the chips under the bar: the same filters and the same addresses as the links in the column beside the list.
  const chips = activeFilterChips({ search, tag, tagName, minPrice, maxPrice });
  const priceActive = chips.some((chip) => chip.key === "price");
  const filterOptions = PRICE_RANGES.map((range) => ({
    label: range.label,
    href: buildHref({ min_price: range.min, max_price: range.max }),
    active: minPrice === range.min && maxPrice === range.max,
  }));

  // Nothing to filter or sort: say so calmly instead of showing a toolbar over an empty grid.
  if (!showSkeleton && !result && failed) {
    return (
      <div>
      {showBreadcrumb && <ListBreadcrumb label={breadcrumbLabel} />}
        <EmptyState
          title="We could not load the collection"
          text="Something went wrong on our side. Please refresh in a moment, or get in touch and we will help you."
        />
      </div>
    );
  }

  if (!showSkeleton && products.length === 0 && !filtersActive) {
    return (
      <div>
      {showBreadcrumb && <ListBreadcrumb label={breadcrumbLabel} />}
        <EmptyState
          title={emptyTitle}
          text={emptyText}
          linkHref={emptyLink?.href}
          linkLabel={emptyLink?.label}
        />
      </div>
    );
  }

  return (
    <div>
      {showBreadcrumb && <ListBreadcrumb label={breadcrumbLabel} />}

      <div className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        {/* Phone: Filter and Sort in one row that stays under the header; the filters that are on sit under it as chips, then the count. */}
        <PhoneListBar>
          <FilterSheet options={filterOptions} clearHref={buildHref({ min_price: undefined, max_price: undefined })} count={chips.length} priceActive={priceActive} />
          <SortDropdown variant="bar" />
        </PhoneListBar>
        <ActiveFilterChips chips={chips.map((chip) => ({ key: chip.key, label: chip.label, href: buildHref(chip.remove) }))} />
        <p className="my-4 text-body text-stone sm:hidden">{showSkeleton ? "Loading…" : countOf(meta?.total ?? 0, "product")}</p>

        {tag && (
          <p className="mb-6 hidden text-body text-stone sm:block">
            Tagged: <span className="text-charcoal">{tagName}</span>.{" "}
            <Link href={buildHref({ tag: undefined })} className="text-navy underline">
              Show all
            </Link>
          </p>
        )}

        <div className="flex flex-col gap-8 sm:flex-row">
          <aside className="hidden shrink-0 sm:block sm:w-56">
            <PriceFilterPanel buildHref={buildHref} activeMin={minPrice} activeMax={maxPrice} />
          </aside>

          <div className="flex-1">
            <div className="mb-6 hidden items-center justify-between sm:flex">
              <p className="text-body text-stone">
                {showSkeleton ? "Loading…" : countOf(meta?.total ?? 0, "product")}
              </p>
              <SortDropdown />
            </div>

            {showSkeleton ? (
              <p className="py-20 text-center text-stone">One moment, setting out the collection…</p>
            ) : products.length > 0 ? (
              <ProductGrid products={products} dimmed={loading} />
            ) : (
              <EmptyState
                title="Nothing matches yet"
                text="Try loosening the filters, or let the Gift finder help you find the right gift."
                linkHref="/gift-finder"
                linkLabel="Find the right gift"
              />
            )}

            {meta && meta.last_page > 1 && (
              <div className="mt-14 flex items-center justify-center gap-2">
                {Array.from({ length: meta.last_page }, (_, i) => i + 1).map((page) => (
                  <Link
                    key={page}
                    href={buildHref({ page })}
                    className={`flex h-11 w-11 items-center justify-center rounded-btn text-body font-medium transition-colors ${
                      page === meta.current_page ? "bg-navy text-ivory" : "text-charcoal/70 hover:bg-linen"
                    }`}
                  >
                    {page}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
