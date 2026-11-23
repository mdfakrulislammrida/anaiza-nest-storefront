"use client";

import { useEffect, useState } from "react";
import { ApiError, getProductLive } from "@/lib/api";
import { LIVE_WAIT_MS, loadWithRetry } from "@/lib/liveProduct";
import type { CardSources } from "@/lib/articleProducts";
import type { Product } from "@/lib/types";

interface LiveState {
  key: string;
  live: Record<string, Product | null | undefined>;
  failed: Record<string, boolean | undefined>;
  settled: boolean;
}

const fresh = (key: string): LiveState => ({ key, live: {}, failed: {}, settled: false });

/** One product as it is now: the product, or null when the shop says it is gone or not active (a 404). One more try after a pause for any other failure. */
async function fetchLive(slug: string): Promise<Product | null> {
  return loadWithRetry(async () => {
    try {
      return await getProductLive(slug);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  });
}

/**
 * The live answer for each product an article links to (the page was built earlier, so what it holds can be out of date): fetched once the page is
 * loaded, each with its own retry. `settled` turns true when every one has answered or LIVE_WAIT_MS has passed; a product that has not answered by then is
 * shown as it was built, and its live answer is still used if it arrives later.
 */
export function useArticleProducts(slugs: string[], baked: Record<string, Product | undefined>): CardSources<Product> {
  const key = slugs.join("|");
  const [state, setState] = useState<LiveState>(() => fresh(key));
  const current = state.key === key ? state : fresh(key);

  useEffect(() => {
    if (slugs.length === 0) return;

    let cancelled = false;
    let waiting = slugs.length;
    const update = (change: (s: LiveState) => LiveState) => {
      if (!cancelled) setState((s) => change(s.key === key ? s : fresh(key)));
    };
    const timer = window.setTimeout(() => update((s) => ({ ...s, settled: true })), LIVE_WAIT_MS);
    const done = () => {
      waiting -= 1;
      if (waiting === 0) {
        window.clearTimeout(timer);
        update((s) => ({ ...s, settled: true }));
      }
    };

    for (const slug of slugs) {
      fetchLive(slug)
        .then((product) => update((s) => ({ ...s, live: { ...s.live, [slug]: product } })))
        .catch(() => update((s) => ({ ...s, failed: { ...s.failed, [slug]: true } })))
        .finally(done);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // `slugs` is the list `key` was made from.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { baked, live: current.live, failed: current.failed, settled: current.settled };
}
