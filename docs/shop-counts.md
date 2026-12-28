# Shop counts (for Admin > Dashboard)

The shop tells the API when a product is looked at, put in a cart, or searched for (`POST /api/shop-events`), so the admin's dashboard can show it.

- Once per product (or term) per visit, remembered in this tab's `sessionStorage` (`anaiza-counted-events`). In opt-in cookie mode nothing is written to the browser.
- Only the event is sent: no visitor id, no cookie, no page address. The API adds one to a daily total.
- A search that looks like an email address or a phone number is not sent. A search with a filter, tag or category on top is not counted.
- It is separate from GA4, Meta and TikTok: nothing about them changes. If the API does not answer, nothing happens on the page.

Rules: `src/lib/shopCounts.ts` (tested). Browser side: `src/lib/countShopEvent.ts`.

## Deploy

After the API update (`docs/dashboard.md` in anaiza-nest-api has the full steps for both):

1. Keep a zip of the live files of the main domain's folder, without the `api`, `storage` and `admin` links.
2. `git pull origin main && npm ci`, then build as in `docs/cutover.md`.
3. Upload the contents of `out/` (with `.htaccess`). Do not delete `api`, `storage` or `admin`.
4. Open a product in a private window; the view appears in Admin > Dashboard > Products.

## Roll back

Upload the zip from step 1. Counting stops and nothing else changes; the API needs no rollback.
