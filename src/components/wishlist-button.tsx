"use client";

import { Heart } from "lucide-react";
import { useState } from "react";
import { useWishlist, wishlist } from "@/lib/wishlist-store";
import { cn } from "@/lib/utils";
import { useUI } from "./providers";

/**
 * Heart toggle for saving a product. Signed-out shoppers are asked to sign in.
 * Positioning comes from `className` (e.g. "absolute top-3 right-3" or "relative"),
 * so it must set a position for the error popover to anchor to.
 */
export function WishlistButton({ productId, title, className }: { productId: string; title: string; className?: string }) {
  const { user, open } = useUI();
  const saved = useWishlist().has(productId);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!user) return open("auth", { authView: "login" });
    setError(null);
    const message = await wishlist.toggle(productId);
    if (message) {
      setError(message);
      setTimeout(() => setError(null), 4000);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`}
        className="grid size-9 place-content-center rounded-full bg-background/90 shadow transition hover:bg-background"
      >
        <Heart className={cn("size-4 transition", saved ? "fill-red-500 text-red-500" : "text-font")} />
      </button>
      {error && (
        <p role="alert" className="absolute top-full right-0 z-10 mt-1 w-48 rounded-lg bg-primary px-2.5 py-1.5 text-xs text-white shadow-lg">
          {error}
        </p>
      )}
    </div>
  );
}
