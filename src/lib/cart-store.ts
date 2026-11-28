/**
 * Cart store: a tiny external store read with React's useSyncExternalStore.
 * Persists to localStorage so the cart survives reloads. If your backend owns
 * the cart, sync here (e.g. call your API inside `commit`).
 */
import { useSyncExternalStore } from "react";
import type { CartItem, Product } from "./types";
import { getVariant, productPrice } from "./utils";

// Bumped from "maison-cart": carts saved from the old mock catalogue have
// non-database ids that the order action would reject.
const STORAGE_KEY = "cart-v2";
const EMPTY: CartItem[] = [];

let items: CartItem[] = EMPTY;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) items = (JSON.parse(raw) as CartItem[]).filter((i) => i.lineId && i.product?.title);
  } catch {
    items = EMPTY;
  }
}

function commit(next: CartItem[]) {
  items = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — keep in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  hydrate();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const cart = {
  add(product: Product, quantity = 1, variantId?: string) {
    hydrate();
    const variant = getVariant(product, variantId);
    const lineId = `${product.id}:${variant?.id ?? ""}`;
    const existing = items.find((i) => i.lineId === lineId);
    commit(
      existing
        ? items.map((i) => (i.lineId === lineId ? { ...i, product, quantity: i.quantity + quantity } : i))
        : [...items, { lineId, product, quantity, variantId: variant?.id, variantLabel: variant?.label }],
    );
  },
  setQuantity(lineId: string, quantity: number) {
    commit(
      quantity <= 0
        ? items.filter((i) => i.lineId !== lineId)
        : items.map((i) => (i.lineId === lineId ? { ...i, quantity } : i)),
    );
  },
  remove(lineId: string) {
    commit(items.filter((i) => i.lineId !== lineId));
  },
  clear() {
    commit(EMPTY);
  },
};

export function useCart() {
  const list = useSyncExternalStore(
    subscribe,
    () => items,
    () => EMPTY,
  );
  const count = list.reduce((n, i) => n + i.quantity, 0);
  const subtotal = list.reduce((n, i) => n + i.quantity * productPrice(i.product, i.variantId), 0);
  return { items: list, count, subtotal };
}
