"use client";

import Image from "next/image";
import { Check, ChevronDown, ChevronLeft, CircleCheckBig, Copy, Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { getAddressesAction } from "@/app/actions/account";
import { placeOrderAction } from "@/app/actions/orders";
import { isActionError } from "@/lib/actions";
import { cart, useCart } from "@/lib/cart-store";
import type { BankDetails, CartItem, SavedAddress, ShippingMethodId, StoreSettings } from "@/lib/types";
import { cn, formatPrice, isFreeDelivery, productImage, productPrice } from "@/lib/utils";
import { useUI } from "../providers";
import { Button, Field } from "../ui/form";
import { Modal } from "../ui/modal";

const STEPS = ["Information", "Delivery", "Payment"] as const;

type Values = Record<string, string>;

export function CheckoutModal({ settings }: { settings: StoreSettings }) {
  const { modal, close } = useUI();
  return (
    <Modal
      open={modal === "checkout"}
      onClose={close}
      title="Checkout"
      // Full screen on phones, so the delivery and payment steps get the whole height.
      className="w-[min(96vw,64rem)] max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-full max-md:rounded-none"
    >
      <CheckoutBody settings={settings} />
    </Modal>
  );
}

function CheckoutBody({ settings }: { settings: StoreSettings }) {
  const { user, open, close } = useUI();
  const { items, subtotal } = useCart();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({ email: user?.email ?? "", shippingMethod: "standard" });
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<{ id: string; email: string; total: number } | null>(null);
  // Bumped to remount the address fields after picking a saved address.
  const [addressKey, setAddressKey] = useState(0);
  const { bank } = settings;

  // Delivery prices/timelines are set by the admin; the server re-prices the order anyway.
  const deliveryOptions = settings.delivery;
  const method = deliveryOptions.find((m) => m.id === values.shippingMethod) ?? deliveryOptions[0];
  const shipping = isFreeDelivery(method.id, subtotal, settings.freeShippingThreshold) ? 0 : method.price;
  // Item prices already include VAT (see customerPrice), so nothing is added on top.
  const total = subtotal + shipping;

  if (order) {
    return (
      <div className="mx-auto max-w-md px-6 py-12 text-center">
        <CircleCheckBig className="mx-auto size-14 text-secondary" />
        <h3 className="mt-5 font-title text-2xl">Thank you for your order</h3>
        <p className="mt-3 text-sm text-font-light-muted">
          Order <strong className="text-font">{order.id}</strong> has been placed. To complete it, transfer the amount
          below and use your order number as the reference.
        </p>
        {bank && <TransferDetails bank={bank} amount={order.total} reference={order.id} className="mt-6 text-left" />}
        <p className="mt-4 text-xs text-font-light-muted">
          We&apos;ve emailed these details to <strong className="text-font">{order.email}</strong>. We&apos;ll confirm
          once your payment arrives. You can follow your order under Account → Orders.
        </p>
        <Button className="mt-8" onClick={close}>
          Continue shopping
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-sm text-font-light-muted">Your cart is empty.</p>
        <Button className="mt-6" onClick={close}>
          Back to shop
        </Button>
      </div>
    );
  }

  function next(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Values;
    const merged = { ...values, ...data };
    setValues(merged);
    if (step < STEPS.length - 1) {
      setStep(step + 1);
      return;
    }
    setPlacing(true);
    setError(null);
    // Only ids and quantities are sent; the server re-prices everything.
    placeOrderAction({
      email: merged.email,
      items: items.map((i) => ({ productId: i.product.id, variantId: i.variantId, quantity: i.quantity })),
      shippingAddress: {
        name: merged.name,
        address: merged.address,
        city: merged.city,
        region: merged.region,
        phone: merged.phone,
      },
      shippingMethod: merged.shippingMethod as ShippingMethodId,
    })
      .then((result) => {
        if (isActionError(result)) {
          setError(result.error);
          return;
        }
        setOrder({ id: result.orderId, email: merged.email, total: result.total });
        cart.clear();
      })
      .catch(() => setError("We couldn't place your order. Please try again."))
      .finally(() => setPlacing(false));
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 px-5 pt-5 pb-6 md:p-8">
        <Stepper step={step} onStep={setStep} />

        <form onSubmit={next} className="mt-5 space-y-4 md:mt-8 md:space-y-5">
          {step === 0 && (
            <>
              <div className="flex items-center justify-between">
                <h3 className="font-title text-lg">Contact</h3>
                {!user && (
                  <button
                    type="button"
                    onClick={() => open("auth", { authView: "login" })}
                    className="text-sm text-secondary hover:underline"
                  >
                    Have an account? Sign in
                  </button>
                )}
              </div>
              <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={values.email} />
              <h3 className="pt-2 font-title text-lg">Delivery address</h3>
              {user && (
                <SavedAddressPicker
                  onPick={(a) => {
                    setValues((v) => ({ ...v, name: a.name, address: a.address, city: a.city, region: a.region, phone: a.phone }));
                    setAddressKey((k) => k + 1);
                  }}
                />
              )}
              <div key={addressKey} className="space-y-5">
                <Field label="Full name" name="name" autoComplete="name" required maxLength={100} defaultValue={values.name ?? user?.name} />
                <Field label="Address" name="address" autoComplete="street-address" required maxLength={200} defaultValue={values.address} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="City" name="city" autoComplete="address-level2" required maxLength={120} defaultValue={values.city} />
                  <Field label="State" name="region" autoComplete="address-level1" required maxLength={120} defaultValue={values.region} />
                </div>
                <Field label="Phone" name="phone" type="tel" autoComplete="tel" required maxLength={30} defaultValue={values.phone} />
              </div>
            </>
          )}

          {step === 1 && (
            <>
              <h3 className="font-title text-lg">Delivery method</h3>
              <div className="space-y-2.5">
                {deliveryOptions.map((m) => {
                  const free = isFreeDelivery(m.id, subtotal, settings.freeShippingThreshold);
                  return (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-4 rounded-xl border border-font-light px-4 py-3 transition has-checked:border-primary has-checked:bg-font-light/20 md:p-4"
                    >
                      <input
                        type="radio"
                        name="shippingMethod"
                        value={m.id}
                        defaultChecked={values.shippingMethod === m.id}
                        onChange={() => setValues((v) => ({ ...v, shippingMethod: m.id }))}
                        className="size-4 accent-primary"
                      />
                      <span className="flex-1">
                        <span className="block text-sm font-medium">{m.name}</span>
                        <span className="block text-xs text-font-light-muted">{m.eta}</span>
                      </span>
                      <span className="text-sm font-medium">{free ? "Free" : formatPrice(m.price)}</span>
                    </label>
                  );
                })}
              </div>
              <ReviewRow
                label="Ship to"
                value={`${values.address}, ${values.city}, ${values.region}`}
                onEdit={() => setStep(0)}
              />
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="flex items-center gap-2 font-title text-lg">
                <Landmark className="size-4" /> Pay by bank transfer
              </h3>
              {bank ? (
                <>
                  <p className="text-xs text-font-light-muted md:text-sm">
                    Transfer the total to this account. Once you place your order, use your order number as the
                    reference. We&apos;ll confirm when the payment arrives.
                  </p>
                  <TransferDetails bank={bank} amount={total} />
                </>
              ) : (
                <p role="alert" className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                  Bank transfer details aren&apos;t available right now, so orders can&apos;t be placed. Please try again later.
                </p>
              )}
              <ReviewRow
                label="Deliver"
                value={`${method.name} to ${values.address}, ${values.city}`}
                onEdit={() => setStep(1)}
              />
            </>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Back and continue share one row, even on phones, to save height. */}
          <div className="flex items-center justify-between gap-3 pt-2 md:gap-4 md:pt-4">
            <button
              type="button"
              onClick={() => (step > 0 ? setStep(step - 1) : open("cart"))}
              className="flex shrink-0 items-center gap-1 text-sm text-font-light-muted hover:text-font"
            >
              <ChevronLeft className="size-4" />
              <span className="sm:hidden">Back</span>
              <span className="hidden sm:inline">Back to {step > 0 ? STEPS[step - 1].toLowerCase() : "cart"}</span>
            </button>
            <Button
              type="submit"
              loading={placing}
              disabled={step === STEPS.length - 1 && !bank}
              className="min-w-0 flex-1 px-4 sm:flex-none sm:min-w-48 sm:px-5"
            >
              {step < STEPS.length - 1 ? `Continue to ${STEPS[step + 1].toLowerCase()}` : `Place order · ${formatPrice(total)}`}
            </Button>
          </div>
        </form>
      </div>

      <OrderSummary items={items} subtotal={subtotal} shipping={shipping} total={total} />
    </div>
  );
}

function Stepper({ step, onStep }: { step: number; onStep: (s: number) => void }) {
  return (
    <ol className="flex items-center gap-2 text-sm">
      {STEPS.map((label, i) => (
        <li key={label} className="flex items-center gap-2">
          <button
            type="button"
            disabled={i >= step}
            onClick={() => onStep(i)}
            className={cn("flex items-center gap-2", i < step && "hover:text-secondary", i > step && "text-font-muted")}
            aria-current={i === step ? "step" : undefined}
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full border text-xs",
                i < step && "border-primary bg-primary text-white",
                i === step && "border-primary font-semibold",
                i > step && "border-font-muted",
              )}
            >
              {i < step ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn("hidden sm:inline", i === step && "font-medium")}>{label}</span>
          </button>
          {i < STEPS.length - 1 && <span className="h-px w-6 bg-font-light sm:w-10" />}
        </li>
      ))}
    </ol>
  );
}

/** The admin's bank account plus the amount to send, each with a copy button. */
function TransferDetails({
  bank,
  amount,
  reference,
  className,
}: {
  bank: BankDetails;
  amount: number;
  reference?: string;
  className?: string;
}) {
  const rows: { label: string; value: string; copy?: string; strong?: boolean }[] = [
    { label: "Amount", value: formatPrice(amount), copy: String(amount), strong: true },
    { label: "Bank", value: bank.bankName },
    { label: "Account number", value: bank.accountNumber, copy: bank.accountNumber, strong: true },
    { label: "Account name", value: bank.accountName },
    ...(reference ? [{ label: "Reference", value: reference, copy: reference, strong: true }] : []),
  ];

  return (
    <dl className={cn("divide-y divide-font-light rounded-xl border border-font-light bg-font-light/20 text-sm", className)}>
      {rows.map((row) => (
        <div key={row.label} className="flex items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5">
          <dt className="w-24 shrink-0 text-xs text-font-light-muted sm:w-32 sm:text-sm">{row.label}</dt>
          <dd className={cn("min-w-0 flex-1 break-words", row.strong && "font-semibold tabular-nums")}>{row.value}</dd>
          {row.copy && <CopyButton value={row.copy} label={row.label} />}
        </div>
      ))}
    </dl>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* clipboard blocked: the value is still visible to copy by hand */
        }
      }}
      aria-label={`Copy ${label.toLowerCase()}`}
      className="flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs text-secondary transition hover:bg-font-light/50"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** Chips for the customer's saved addresses (Account → Addresses); picking one fills the form. */
function SavedAddressPicker({ onPick }: { onPick: (address: SavedAddress) => void }) {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAddressesAction().then(
      (result) => {
        if (!cancelled && !isActionError(result)) setAddresses(result);
      },
      () => {
        /* no saved addresses offered; the form still works */
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (addresses.length === 0) return null;

  return (
    <div>
      <p className="mb-2 text-sm text-font-light-muted">Use a saved address</p>
      <div className="flex flex-wrap gap-2">
        {addresses.map((a) => (
          <button
            key={a.id}
            type="button"
            aria-pressed={picked === a.id}
            onClick={() => {
              setPicked(a.id);
              onPick(a);
            }}
            className={cn(
              "max-w-full rounded-xl border px-3 py-2 text-left text-xs transition",
              picked === a.id ? "border-primary bg-font-light/30" : "border-font-light hover:border-primary",
            )}
          >
            <span className="block font-medium">
              {a.name}
              {a.isDefault && <span className="ml-1.5 font-normal text-font-light-muted">· Default</span>}
            </span>
            <span className="block truncate text-font-light-muted">
              {a.address}, {a.city}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ReviewRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-font-light px-3 py-2.5 text-sm sm:gap-4 sm:px-4 sm:py-3">
      <span className="w-14 shrink-0 text-font-light-muted sm:w-16">{label}</span>
      <span className="min-w-0 flex-1 truncate">{value}</span>
      <button type="button" onClick={onEdit} className="text-secondary hover:underline">
        Change
      </button>
    </div>
  );
}

function OrderSummary({
  items,
  subtotal,
  shipping,
  total,
}: {
  items: CartItem[];
  subtotal: number;
  shipping: number;
  total: number;
}) {
  // Phones: a one-line bar above the form (collapsed by default) so the steps fit the screen.
  const [expanded, setExpanded] = useState(false);
  const count = items.reduce((n, i) => n + i.quantity, 0);

  return (
    <aside className="order-first border-b border-font-light bg-font-light/20 md:order-none md:border-b-0 md:border-l md:p-8">
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 px-5 py-3 text-sm md:hidden"
      >
        <span className="font-medium">Order summary</span>
        <span className="text-font-light-muted">
          ({count} item{count === 1 ? "" : "s"})
        </span>
        <ChevronDown className={cn("size-4 text-font-light-muted transition", expanded && "rotate-180")} />
        <span className="ml-auto font-semibold tabular-nums">{formatPrice(total)}</span>
      </button>

      <div className={cn("px-5 pb-5 md:block md:p-0", !expanded && "hidden")}>
      <h3 className="hidden font-title text-lg md:block">Order summary</h3>
      {/* On larger screens a long cart scrolls here instead of stretching the modal past the screen. */}
      <ul className="space-y-4 overflow-y-auto overscroll-contain md:mt-5 md:max-h-[max(4.5rem,calc(90dvh_-_25rem))] md:pr-1">
        {items.map((item) => (
          <li key={item.lineId} className="flex items-center gap-3">
            <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-lg bg-font-light">
              <Image src={productImage(item.product, item.variantId)} alt="" fill sizes="56px" className="object-cover" />
              <span className="absolute -top-0 -right-0 flex size-5 items-center justify-center rounded-bl-lg bg-primary text-[10px] text-white">
                {item.quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">{item.product.title}</p>
              {item.variantLabel && <p className="text-xs text-font-light-muted">{item.variantLabel}</p>}
            </div>
            <p className="text-sm">{formatPrice(productPrice(item.product, item.variantId) * item.quantity)}</p>
          </li>
        ))}
      </ul>

      <form className="mt-6 flex gap-2" onSubmit={(e) => e.preventDefault()}>
        <input
          name="discount"
          placeholder="Discount code"
          aria-label="Discount code"
          className="min-w-0 flex-1 rounded-lg border border-font-light bg-background px-3 py-2 text-sm outline-none focus:border-primary"
        />
        <Button variant="outline" className="rounded-lg px-4 py-2">
          Apply
        </Button>
      </form>

      <dl className="mt-6 space-y-2 border-t border-font-light pt-5 text-sm">
        <Row label="Subtotal" value={formatPrice(subtotal)} />
        <Row label="Shipping" value={shipping === 0 ? "Free" : formatPrice(shipping)} />
        <div className="flex justify-between border-t border-font-light pt-3 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(total)}</dd>
        </div>
      </dl>
      </div>
    </aside>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-font-light-muted">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
