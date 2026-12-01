"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Minus, Plus, Truck, X } from "lucide-react";
import { useState } from "react";
import { cart } from "@/lib/cart-store";
import type { Product } from "@/lib/types";
import { cn, formatPrice, productGallery, productImage, productPrice } from "@/lib/utils";
import { useUI } from "../providers";
import { Button } from "../ui/form";
import { Modal } from "../ui/modal";
import { WishlistButton } from "../wishlist-button";

type Props = {
  product: Product | null;
  category?: string;
  onClose: () => void;
  /** Set in Admin → Settings; null = no free delivery. */
  freeShippingThreshold: number | null;
};

export function QuickViewModal({ product, category, onClose, freeShippingThreshold }: Props) {
  return (
    <Modal
      open={product !== null}
      onClose={onClose}
      title={product?.title ?? "Product"}
      hideTitle
      className="w-[min(94vw,56rem)]"
    >
      {product && (
        <QuickViewBody
          key={product.id}
          product={product}
          category={category}
          onClose={onClose}
          freeShippingThreshold={freeShippingThreshold}
        />
      )}
    </Modal>
  );
}

function QuickViewBody({
  product,
  category,
  onClose,
  freeShippingThreshold,
}: Pick<Props, "onClose" | "freeShippingThreshold"> & { product: Product; category?: string }) {
  const { open } = useUI();
  const { variants, inventory } = product;
  // A single variant needs no choice; several need one before adding to cart.
  const [variantId, setVariantId] = useState<string | null>(variants.length === 1 ? variants[0].id : null);
  const [qty, setQty] = useState(1);
  const needsChoice = variants.length > 0 && !variantId;
  const soldOut = inventory <= 0;

  // Gallery photos + option photos. Picking an option jumps to its photo.
  const gallery = productGallery(product);
  const [activeImage, setActiveImage] = useState(() => productImage(product, variantId ?? undefined));
  const activeIndex = Math.max(0, gallery.indexOf(activeImage));
  const step = (by: number) => setActiveImage(gallery[(activeIndex + by + gallery.length) % gallery.length]);

  function chooseVariant(id: string) {
    setVariantId(id);
    setActiveImage(productImage(product, id));
  }

  return (
    // grid-cols-1 (= minmax(0, 1fr)) + min-w-0: without them the single mobile column grows to the
    // thumbnail strip's full width and the whole modal scrolls sideways.
    <div className="grid grid-cols-1 md:grid-cols-2">
      <div className="flex min-w-0 flex-col bg-font-light/50">
        <div className="relative aspect-4/5 md:aspect-auto md:min-h-[28rem] md:flex-1">
          <Image src={activeImage} alt={product.title} fill sizes="(min-width: 768px) 28rem, 94vw" className="object-cover" />
          {gallery.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous image"
                className="absolute top-1/2 left-3 grid size-9 -translate-y-1/2 place-content-center rounded-full bg-background/85 shadow transition hover:bg-background"
              >
                <ChevronLeft className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next image"
                className="absolute top-1/2 right-3 grid size-9 -translate-y-1/2 place-content-center rounded-full bg-background/85 shadow transition hover:bg-background"
              >
                <ChevronRight className="size-4" />
              </button>
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-background/85 px-2.5 py-0.5 text-xs tabular-nums shadow">
                {activeIndex + 1} / {gallery.length}
              </span>
            </>
          )}
        </div>

        {gallery.length > 1 && (
          // Only this strip scrolls sideways (swipe on touch screens), snapping to each thumbnail.
          <div
            className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain scroll-px-3 p-3"
            role="group"
            aria-label="Product images"
          >
            {gallery.map((url, i) => (
              <button
                key={url}
                type="button"
                onClick={() => setActiveImage(url)}
                aria-label={`Show image ${i + 1}`}
                aria-current={i === activeIndex}
                className={cn(
                  "relative size-16 shrink-0 snap-start overflow-hidden rounded-lg border-2 transition",
                  i === activeIndex ? "border-primary" : "border-transparent opacity-70 hover:opacity-100",
                )}
              >
                <Image src={url} alt="" fill sizes="64px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col p-6 md:p-8">
        <button
          type="button"
          onClick={onClose}
          className="mb-4 flex h-9 items-center gap-1.5 self-end rounded-full border border-font-light bg-background/90 px-3.5 text-sm text-font transition hover:bg-font-light/40"
        >
          <X className="size-4" aria-hidden />
          Close
        </button>
        {category && <p className="text-xs tracking-wider text-font-light-muted uppercase">{category}</p>}
        <div className="mt-2 flex items-start justify-between gap-3">
          <h2 className="font-title text-2xl md:text-3xl">{product.title}</h2>
          <WishlistButton productId={product.id} title={product.title} className="relative shrink-0 [&>button]:border [&>button]:border-font-light [&>button]:shadow-none" />
        </div>
        <p className="mt-4 flex items-baseline gap-3 text-xl">
          <span className="font-semibold">{formatPrice(productPrice(product, variantId ?? undefined))}</span>
        </p>
        {product.description && (
          // HTML from the admin editor, sanitized with an allowlist on save (src/lib/sanitize.ts).
          <div
            className="mt-4 space-y-3 text-sm leading-relaxed text-font-light-muted [&_a]:text-secondary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-font-light [&_blockquote]:pl-3 [&_h2]:font-title [&_h2]:text-base [&_h2]:text-font [&_h3]:font-medium [&_h3]:text-font [&_ol]:list-decimal [&_ol]:pl-5 [&_strong]:text-font [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: product.description }}
          />
        )}

        {variants.length > 1 && (
          <fieldset className="mt-6">
            <legend className="mb-2 text-sm font-medium">Option</legend>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={variantId === v.id}
                  onClick={() => chooseVariant(v.id)}
                  className={cn(
                    "h-10 min-w-12 rounded-lg border px-3 text-sm transition",
                    variantId === v.id ? "border-primary bg-primary text-white" : "border-font-light hover:border-primary",
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className="mt-6 flex gap-3">
          <div className="flex items-center rounded-full border border-font-light">
            <button type="button" aria-label="Decrease quantity" onClick={() => setQty((q) => Math.max(1, q - 1))} className="p-3">
              <Minus className="size-4" />
            </button>
            <span className="w-6 text-center text-sm tabular-nums">{qty}</span>
            <button type="button" aria-label="Increase quantity" onClick={() => setQty((q) => Math.min(inventory, q + 1))} className="p-3">
              <Plus className="size-4" />
            </button>
          </div>
          <Button
            className="flex-1"
            disabled={needsChoice || soldOut}
            onClick={() => {
              cart.add(product, qty, variantId ?? undefined);
              onClose();
              open("cart");
            }}
          >
            {soldOut ? "Sold out" : needsChoice ? "Select an option" : "Add to cart"}
          </Button>
        </div>

        <p className="mt-auto flex items-center gap-2 pt-6 text-xs text-font-light-muted">
          <Truck className="size-4" />
          {freeShippingThreshold != null && <>Free shipping over {formatPrice(freeShippingThreshold)} · </>}
          Free 30-day returns
        </p>
      </div>
    </div>
  );
}
