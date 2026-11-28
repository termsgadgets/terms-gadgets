"use client";

import Image from "next/image";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { cart, useCart } from "@/lib/cart-store";
import { formatPrice, productImage, productPrice } from "@/lib/utils";
import { useUI } from "../providers";
import { Button } from "../ui/form";
import { Modal } from "../ui/modal";

/** `freeShippingThreshold`: set in Admin → Settings; null hides the free-shipping progress bar. */
export function CartModal({ freeShippingThreshold }: { freeShippingThreshold: number | null }) {
  const { modal, close, open, user } = useUI();
  const { items, count, subtotal } = useCart();
  const remaining = freeShippingThreshold == null ? 0 : Math.max(0, freeShippingThreshold - subtotal);
  const progress = freeShippingThreshold ? Math.min(100, (subtotal / freeShippingThreshold) * 100) : 0;

  return (
    <Modal
      open={modal === "cart"}
      onClose={close}
      title={`Your cart${count ? ` (${count})` : ""}`}
      variant="right"
    >
      {items.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center px-8 py-24 text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-font-light/50">
            <ShoppingBag className="size-7" />
          </div>
          <h3 className="mt-5 font-title text-xl">Your cart is empty</h3>
          <p className="mt-2 text-sm text-font-light-muted">
            Looks like you haven&apos;t added anything yet.
          </p>
          <Button className="mt-6" onClick={close}>
            Continue shopping
          </Button>
        </div>
      ) : (
        <div className="flex min-h-full flex-col">
          {freeShippingThreshold != null && (
          <div className="border-b border-font-light px-6 py-4">
            <p className="text-sm">
              {remaining > 0 ? (
                <>
                  You&apos;re <strong>{formatPrice(remaining)}</strong> away from free shipping.
                </>
              ) : (
                <>🎉 You&apos;ve unlocked free shipping.</>
              )}
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-font-light">
              <div className="h-full rounded-full bg-secondary transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
          )}

          <ul className="flex-1 divide-y divide-font-light px-6">
            {items.map((item) => (
              <li key={item.lineId} className="flex gap-4 py-5">
                <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-font-light/50">
                  <Image src={productImage(item.product, item.variantId)} alt={item.product.title} fill sizes="80px" className="object-cover" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.product.title}</p>
                      {item.variantLabel && <p className="mt-0.5 text-xs text-font-light-muted">{item.variantLabel}</p>}
                    </div>
                    <p className="text-sm font-medium">{formatPrice(productPrice(item.product, item.variantId) * item.quantity)}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between">
                    <div className="flex items-center rounded-full border border-font-light">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => cart.setQuantity(item.lineId, item.quantity - 1)}
                        className="p-2"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => cart.setQuantity(item.lineId, item.quantity + 1)}
                        disabled={item.quantity >= item.product.inventory}
                        className="p-2"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => cart.remove(item.lineId)}
                      className="flex items-center gap-1 text-xs text-font-light-muted hover:text-red-600"
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="sticky bottom-0 space-y-3 border-t border-font-light bg-background p-6">
            <div className="flex justify-between text-sm">
              <span className="text-font-light-muted">Subtotal</span>
              <span className="font-semibold">{formatPrice(subtotal)}</span>
            </div>
            <p className="text-xs text-font-light-muted">Shipping and taxes calculated at checkout.</p>
            {/* Checkout requires an account: guests sign in first, then continue straight to checkout. */}
            <Button
              className="w-full"
              onClick={() => (user ? open("checkout") : open("auth", { authView: "login", then: "checkout" }))}
            >
              Checkout
            </Button>
            <button
              type="button"
              onClick={close}
              className="w-full text-center text-sm text-font-light-muted underline-offset-4 hover:text-font hover:underline"
            >
              Continue shopping
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
