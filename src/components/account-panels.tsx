"use client";

import { ChevronDown, ChevronLeft, Heart, LifeBuoy, MapPin, Package, Trash2 } from "lucide-react";
import Image from "next/image";
import { useEffect, useEffectEvent, useState, useTransition, type ReactNode } from "react";
import {
  deleteAddressAction,
  getAddressesAction,
  getMyOrdersAction,
  getWishlistAction,
  saveAddressAction,
  setDefaultAddressAction,
} from "@/app/actions/account";
import { isActionError, type ActionError } from "@/lib/actions";
import { cart } from "@/lib/cart-store";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import type { Order, OrderStatus, Product, SavedAddress } from "@/lib/types";
import { addedVat, cn, formatPrice, PRODUCT_IMAGE_FALLBACK, productImage, productPrice } from "@/lib/utils";
import { wishlist } from "@/lib/wishlist-store";
import { useUI } from "./providers";
import { SupportPanel } from "./support-panel";
import { Button, Field } from "./ui/form";

export type AccountSection = "orders" | "addresses" | "wishlist" | "support";

export const ACCOUNT_SECTIONS: { id: AccountSection; label: string; icon: ReactNode }[] = [
  { id: "orders", label: "Orders", icon: <Package className="size-4" /> },
  { id: "addresses", label: "Addresses", icon: <MapPin className="size-4" /> },
  { id: "wishlist", label: "Wishlist", icon: <Heart className="size-4" /> },
  { id: "support", label: "Support", icon: <LifeBuoy className="size-4" /> },
];

export function AccountSectionView({
  section,
  onBack,
  ticketId,
}: {
  section: AccountSection;
  onBack: () => void;
  /** Support: open this conversation directly (link from a reply email). */
  ticketId?: string;
}) {
  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 mb-4 flex items-center gap-1 text-sm text-font-light-muted hover:text-font"
      >
        <ChevronLeft className="size-4" /> Account
      </button>
      {section === "orders" ? (
        <OrdersPanel />
      ) : section === "addresses" ? (
        <AddressesPanel />
      ) : section === "wishlist" ? (
        <WishlistPanel />
      ) : (
        <SupportPanel initialTicketId={ticketId} />
      )}
    </div>
  );
}

/* ───────────────────────────── Loading helper ───────────────────────────── */

type Loadable<T> = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: T };

/** Runs a read action when the panel opens, with a retry. */
function useLoad<T>(load: () => Promise<T | ActionError>) {
  const [state, setState] = useState<Loadable<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const run = useEffectEvent(load);

  useEffect(() => {
    let cancelled = false;
    run().then(
      (result) => {
        if (!cancelled) setState(isActionError(result) ? { status: "error", error: result.error } : { status: "ready", data: result });
      },
      () => {
        if (!cancelled) setState({ status: "error", error: "Couldn't load. Check your connection and try again." });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return {
    state,
    retry: () => {
      setState({ status: "loading" });
      setAttempt((n) => n + 1);
    },
    setData: (data: T) => setState({ status: "ready", data }),
  };
}

function Loading() {
  return (
    <div className="space-y-3" aria-label="Loading" role="status">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-xl bg-font-light/50" />
      ))}
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="rounded-xl bg-red-50 px-4 py-6 text-center text-sm text-red-700">
      <p>{message}</p>
      <button type="button" onClick={onRetry} className="mt-2 font-medium underline underline-offset-4">
        Try again
      </button>
    </div>
  );
}

function Empty({ icon, title, message }: { icon: ReactNode; title: string; message: string }) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-font-light px-6 py-10 text-center">
      <span className="text-font-muted">{icon}</span>
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 text-sm text-font-light-muted">{message}</p>
    </div>
  );
}

/* ──────────────────────────────── Orders ──────────────────────────────── */

const STATUS_STYLES: Record<OrderStatus, string> = {
  pending: "bg-amber-50 text-amber-700",
  paid: "bg-sky-50 text-sky-700",
  processing: "bg-indigo-50 text-indigo-700",
  shipped: "bg-violet-50 text-violet-700",
  delivered: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-stone-100 text-stone-600",
};

const orderDate = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

function OrdersPanel() {
  const { state, retry } = useLoad(getMyOrdersAction);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError message={state.error} onRetry={retry} />;
  if (state.data.length === 0) {
    return <Empty icon={<Package className="size-8" />} title="No orders yet" message="Orders you place will show up here." />;
  }

  return (
    <ul className="space-y-3">
      {state.data.map((order) => (
        <OrderRow key={order.id} order={order} />
      ))}
    </ul>
  );
}

function OrderRow({ order }: { order: Order }) {
  const [open, setOpen] = useState(false);
  const itemCount = order.items.reduce((n, i) => n + i.quantity, 0);
  const address = order.shippingAddress;

  return (
    <li className="rounded-xl border border-font-light">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{order.orderNumber}</p>
            <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", STATUS_STYLES[order.status])}>
              {ORDER_STATUS_LABELS[order.status]}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-font-light-muted">
            {orderDate.format(new Date(order.createdAt))} · {itemCount} item{itemCount === 1 ? "" : "s"}
          </p>
        </div>
        <p className="text-sm font-semibold tabular-nums">{formatPrice(order.total)}</p>
        <ChevronDown className={cn("size-4 shrink-0 text-font-muted transition", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-font-light px-4 py-4 text-sm">
          <ul className="space-y-3">
            {order.items.map((item, i) => (
              <li key={`${item.productId}-${item.variantId ?? ""}-${i}`} className="flex items-center gap-3">
                <div className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-font-light/50">
                  <Image src={item.mediaUrl || PRODUCT_IMAGE_FALLBACK} alt="" fill sizes="48px" className="object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate">{item.title}</p>
                  {item.variantLabel && item.variantLabel !== "Default" && (
                    <p className="text-xs text-font-light-muted">{item.variantLabel}</p>
                  )}
                </div>
                <p className="text-xs whitespace-nowrap text-font-light-muted tabular-nums">
                  {item.quantity} × {formatPrice(item.unitPrice)}
                </p>
              </li>
            ))}
          </ul>

          <dl className="space-y-1 border-t border-font-light pt-3 text-xs text-font-light-muted">
            <Row label="Subtotal" value={formatPrice(order.subtotal)} />
            <Row label={`Delivery (${order.shippingMethod.name})`} value={order.shippingFee ? formatPrice(order.shippingFee) : "Free"} />
            {/* Only older orders had VAT added on top; current prices already include it. */}
            {addedVat(order) > 0 && <Row label="VAT" value={formatPrice(addedVat(order))} />}
            <Row label="Total" value={formatPrice(order.total)} strong />
          </dl>

          {order.fulfillment === "pickup" ? (
            <div className="border-t border-font-light pt-3 text-xs text-font-light-muted">
              <p className="mb-1 font-medium text-font">Collect from our store</p>
              {order.pickupLocation && (
                <>
                  <p>{order.pickupLocation.address}</p>
                  <p>
                    {[order.pickupLocation.phone, order.pickupLocation.email, order.pickupLocation.hours].filter(Boolean).join(" · ")}
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="border-t border-font-light pt-3 text-xs text-font-light-muted">
              <p className="mb-1 font-medium text-font">Delivering to</p>
              <p>{formatOrderAddress(address)}</p>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "pt-1 text-sm font-semibold text-font")}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function formatOrderAddress(a: Order["shippingAddress"]) {
  return [a.name, a.address, a.city, a.region, a.phone].filter(Boolean).join(", ");
}

/* ────────────────────────────── Addresses ────────────────────────────── */

function AddressesPanel() {
  const { state, retry, setData } = useLoad(getAddressesAction);
  // null = list, "new" = adding, otherwise the address being edited.
  const [editing, setEditing] = useState<SavedAddress | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError message={state.error} onRetry={retry} />;

  const addresses = state.data;

  function mutate(id: string, run: () => Promise<SavedAddress[] | ActionError>) {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      try {
        const result = await run();
        if (isActionError(result)) setError(result.error);
        else setData(result);
      } catch {
        setError("Something went wrong. Please try again.");
      } finally {
        setBusyId(null);
      }
    });
  }

  if (editing) {
    return (
      <AddressForm
        address={editing === "new" ? undefined : editing}
        isFirst={addresses.length === 0}
        onCancel={() => setEditing(null)}
        onSaved={(list) => {
          setData(list);
          setEditing(null);
        }}
      />
    );
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      {addresses.length === 0 ? (
        <Empty icon={<MapPin className="size-8" />} title="No saved addresses" message="Save an address to check out faster." />
      ) : (
        <ul className="space-y-3">
          {addresses.map((a) => (
            <li key={a.id} className={cn("rounded-xl border p-4 text-sm", a.isDefault ? "border-primary" : "border-font-light", busyId === a.id && "opacity-60")}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium">
                    {a.name}
                    {a.isDefault && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-white">Default</span>}
                  </p>
                  <p className="mt-1 text-font-light-muted">
                    {a.address}, {a.city}, {a.region}
                  </p>
                  <p className="text-font-light-muted">{a.phone}</p>
                </div>
                <button
                  type="button"
                  onClick={() => mutate(a.id, () => deleteAddressAction(a.id))}
                  disabled={busyId !== null}
                  aria-label={`Remove address for ${a.name}`}
                  className="-mr-1 rounded-full p-1.5 text-font-muted transition hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
              <div className="mt-3 flex gap-4 text-xs font-medium">
                <button type="button" onClick={() => setEditing(a)} disabled={busyId !== null} className="hover:underline">
                  Edit
                </button>
                {!a.isDefault && (
                  <button
                    type="button"
                    onClick={() => mutate(a.id, () => setDefaultAddressAction(a.id))}
                    disabled={busyId !== null}
                    className="text-font-light-muted hover:text-font hover:underline"
                  >
                    Set as default
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {addresses.length < 10 && (
        <Button variant="outline" className="w-full" onClick={() => setEditing("new")}>
          Add an address
        </Button>
      )}
    </div>
  );
}

function AddressForm({
  address,
  isFirst,
  onCancel,
  onSaved,
}: {
  address?: SavedAddress;
  isFirst: boolean;
  onCancel: () => void;
  onSaved: (list: SavedAddress[]) => void;
}) {
  const { user } = useUI();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveAddressAction({
          id: address?.id,
          name: text("name"),
          phone: text("phone"),
          address: text("address"),
          city: text("city"),
          region: text("region"),
          isDefault: isFirst || data.get("isDefault") === "on",
        });
        if (isActionError(result)) setError(result.error);
        else onSaved(result);
      } catch {
        setError("The address couldn't be saved. Please try again.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="font-medium">{address ? "Edit address" : "New address"}</p>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <Field label="Full name" name="name" autoComplete="name" required maxLength={100} defaultValue={address?.name ?? user?.name} />
      <Field label="Phone" name="phone" type="tel" autoComplete="tel" required maxLength={30} defaultValue={address?.phone} />
      <Field label="Address" name="address" autoComplete="street-address" required maxLength={200} defaultValue={address?.address} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="City" name="city" autoComplete="address-level2" required maxLength={120} defaultValue={address?.city} />
        <Field label="State" name="region" autoComplete="address-level1" required maxLength={120} defaultValue={address?.region} />
      </div>
      {!isFirst && !address?.isDefault && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isDefault" className="size-4 accent-primary" /> Make this my default address
        </label>
      )}
      <div className="flex gap-3">
        <Button type="button" variant="ghost" className="flex-1" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" loading={pending}>
          Save address
        </Button>
      </div>
    </form>
  );
}

/* ─────────────────────────────── Wishlist ─────────────────────────────── */

function WishlistPanel() {
  const { state, retry, setData } = useLoad(getWishlistAction);
  const [error, setError] = useState<string | null>(null);

  if (state.status === "loading") return <Loading />;
  if (state.status === "error") return <LoadError message={state.error} onRetry={retry} />;
  if (state.data.length === 0) {
    return (
      <Empty
        icon={<Heart className="size-8" />}
        title="Your wishlist is empty"
        message="Tap the heart on any product to save it for later."
      />
    );
  }

  const products = state.data;

  async function remove(product: Product) {
    setError(null);
    setData(products.filter((p) => p.id !== product.id));
    const message = await wishlist.toggle(product.id);
    if (message) {
      setError(message);
      setData(products);
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <ul className="space-y-3">
        {products.map((product) => (
          <WishlistRow key={product.id} product={product} onRemove={() => remove(product)} />
        ))}
      </ul>
    </div>
  );
}

function WishlistRow({ product, onRemove }: { product: Product; onRemove: () => void }) {
  const { open } = useUI();
  const { variants } = product;
  const [variantId, setVariantId] = useState(variants[0]?.id);
  const soldOut = product.inventory <= 0;

  return (
    <li className="flex gap-3 rounded-xl border border-font-light p-3">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-font-light/50">
        <Image src={productImage(product, variantId)} alt="" fill sizes="80px" className="object-cover" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{product.title}</p>
            <p className="text-sm font-semibold tabular-nums">{formatPrice(productPrice(product, variantId))}</p>
          </div>
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${product.title} from wishlist`}
            className="-mr-1 rounded-full p-1.5 text-font-muted transition hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="size-4" />
          </button>
        </div>
        <div className="mt-auto flex items-center gap-2">
          {variants.length > 1 && (
            <select
              value={variantId}
              onChange={(e) => setVariantId(e.target.value)}
              aria-label="Option"
              className="h-8 min-w-0 flex-1 rounded-full border border-font-light bg-background px-3 text-xs"
            >
              {variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              cart.add(product, 1, variantId);
              open("cart");
            }}
            className="h-8 shrink-0 rounded-full bg-primary px-4 text-xs font-medium text-white transition hover:bg-primary/85 disabled:opacity-50"
          >
            {soldOut ? "Sold out" : "Add to cart"}
          </button>
        </div>
      </div>
    </li>
  );
}
