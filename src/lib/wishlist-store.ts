/**
 * Wishlist store: the signed-in customer's saved product ids, read with
 * useSyncExternalStore (like the cart). The database is the source of truth;
 * toggles update the UI straight away and roll back if the server refuses.
 */
import { useSyncExternalStore } from "react";
import { getWishlistIdsAction, setWishlistAction } from "@/app/actions/account";
import { isActionError } from "./actions";

const EMPTY: ReadonlySet<string> = new Set();

let ids: ReadonlySet<string> = EMPTY;
const listeners = new Set<() => void>();

function set(next: ReadonlySet<string>) {
  ids = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const wishlist = {
  /** Called when a user signs in (or the page loads signed in). */
  async load() {
    try {
      const result = await getWishlistIdsAction();
      if (!isActionError(result)) set(new Set(result));
    } catch {
      /* offline: hearts just start empty */
    }
  },
  clear() {
    set(EMPTY);
  },
  /** Saves or removes a product. Resolves to an error message, or null on success. */
  async toggle(productId: string): Promise<string | null> {
    const save = !ids.has(productId);
    const before = ids;
    const optimistic = new Set(ids);
    if (save) optimistic.add(productId);
    else optimistic.delete(productId);
    set(optimistic);

    try {
      const result = await setWishlistAction(productId, save);
      if (isActionError(result)) {
        set(before);
        return result.error;
      }
      set(new Set(result));
      return null;
    } catch {
      set(before);
      return "Couldn't update your wishlist. Check your connection.";
    }
  },
};

export function useWishlist() {
  return useSyncExternalStore(
    subscribe,
    () => ids,
    () => EMPTY,
  );
}
