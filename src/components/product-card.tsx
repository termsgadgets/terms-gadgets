"use client";

import Image from "next/image";
import { Eye, Plus } from "lucide-react";
import { cart } from "@/lib/cart-store";
import type { Product } from "@/lib/types";
import { formatPrice, isNewProduct, productImage, productPrice } from "@/lib/utils";
import { useUI } from "./providers";
import { WishlistButton } from "./wishlist-button";

type Props = {
  product: Product;
  categoryName?: string;
  onQuickView: (product: Product) => void;
  preload?: boolean;
};

export function ProductCard({ product, categoryName, onQuickView, preload }: Props) {
  const { open } = useUI();
  const soldOut = product.inventory <= 0;
  // Several variants means the shopper has to pick one first (in quick view).
  const needsChoice = product.variants.length > 1;

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-4/5 overflow-hidden rounded-xl bg-font-light/50">
        <button
          type="button"
          onClick={() => onQuickView(product)}
          className="absolute inset-0 cursor-zoom-in"
          aria-label={`Quick view ${product.title}`}
        >
          <Image
            src={productImage(product)}
            alt={product.title}
            fill
            preload={preload}
            sizes="(min-width: 1280px) 22vw, (min-width: 768px) 30vw, 46vw"
            className="object-cover transition duration-700 ease-out group-hover:scale-105"
          />
        </button>

        <WishlistButton productId={product.id} title={product.title} className="absolute top-3 right-3 z-10" />

        <div className="pointer-events-none absolute top-3 left-3 flex gap-1.5">
          {isNewProduct(product) && (
            <span className="rounded-full bg-background px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase">
              New
            </span>
          )}
        </div>

        <div className="absolute inset-x-3 bottom-3 flex gap-2 transition duration-300 md:translate-y-3 md:opacity-0 md:group-focus-within:translate-y-0 md:group-focus-within:opacity-100 md:group-hover:translate-y-0 md:group-hover:opacity-100">
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              if (needsChoice) return onQuickView(product);
              cart.add(product, 1, product.variants[0]?.id);
              open("cart");
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-primary py-2.5 text-xs font-medium text-white shadow-lg transition hover:bg-primary/85 sm:text-sm"
          >
            {soldOut ? "Sold out" : <><Plus className="size-4" /> Add to cart</>}
          </button>
          <button
            type="button"
            onClick={() => onQuickView(product)}
            className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-background shadow-lg transition hover:bg-font-light sm:flex"
            aria-label={`Quick view ${product.title}`}
          >
            <Eye className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-col px-0.5">
        {categoryName && (
          <p className="mb-1 text-[11px] leading-4 tracking-wider text-font-light-muted uppercase">{categoryName}</p>
        )}
        <h3 className="line-clamp-1 text-sm leading-5 font-medium sm:text-[15px]">{product.title}</h3>
        <p className="mt-1 text-sm leading-5 font-semibold tabular-nums sm:text-[15px]">{formatPrice(productPrice(product))}</p>
      </div>
    </article>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="animate-pulse" aria-hidden>
      <div className="aspect-4/5 rounded-xl bg-font-light/60" />
      <div className="mt-3 h-3 w-1/3 rounded bg-font-light/60" />
      <div className="mt-2 h-4 w-3/4 rounded bg-font-light/60" />
      <div className="mt-1.5 h-4 w-1/4 rounded bg-font-light/60" />
    </div>
  );
}
