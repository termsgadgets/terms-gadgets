'use server';

import { sendError, type ActionError } from "@/lib/actions";
import { getStoreFilterOptions } from "@/lib/product";
import type { FilterOptions } from "@/lib/types";

/**
 * Filter sidebar options (replaces `api.getFilterOptions`).
 * Categories come from constants, collections from the DB (`id` = slug), and
 * `priceRange` is the min/max price of active products. Nothing extra is stored.
 *
 * `page.tsx` is a Server Component, so it can also call `getStoreFilterOptions()`
 * from `@/lib/product` directly.
 */
export async function getFilterOptionsAction(): Promise<FilterOptions | ActionError> {
  try {
    return await getStoreFilterOptions();
  } catch (error) {
    console.error("getFilterOptionsAction failed:", error);
    return sendError("Couldn't load filters.");
  }
}
