"use client";

import Image from "next/image";
import { Check, ChevronLeft, CircleCheckBig, Copy, Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { getAddressesAction } from "@/app/actions/account";
import { placeOrderAction } from "@/app/actions/orders";
import { isActionError } from "@/lib/actions";
import { cart, useCart } from "@/lib/cart-store";
import { TAX_RATE } from "@/lib/constants";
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
    <Modal open={modal === "checkout"} onClose={close} title="Checkout" className="w-[min(96vw,64rem)]">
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
  const tax = subtotal * TAX_RATE;
  const total = subtotal + shipping + tax;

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
    <div className="grid md:grid-cols-[1fr_22rem]">
      <div className="p-6 md:p-8">
        <Stepper step={step} onStep={setStep} />

        <form onSubmit={next} className="mt-8 space-y-5">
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
              <div className="space-y-3">
                {deliveryOptions.map((m) => {
                  const free = isFreeDelivery(m.id, subtotal, settings.freeShippingThreshold);
                  return (
                    <label
                      key={m.id}
                      className="flex cursor-pointer items-center gap-4 rounded-xl border border-font-light p-4 transition has-checked:border-primary has-checked:bg-font-light/20"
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
                  <p className="text-sm text-font-light-muted">
                    Transfer the total to the account below. After you place your order you&apos;ll get an order
                    number. Use it as the transfer reference so we can match your payment.
                  </p>
                  <TransferDetails bank={bank} amount={total} />
                  <p className="text-xs text-font-light-muted">
                    Your order is confirmed once we receive the payment. We&apos;ll email you when it&apos;s confirmed.
                  </p>
                </>
              ) : (
                <p role="alert" className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                  Bank transfer details aren&apos;t available right now, so orders can&apos;t be placed. Please try again later.
                </p>
              )}
              <div className="space-y-2">
                <ReviewRow label="Contact" value={values.email} onEdit={() => setStep(0)} />
                <ReviewRow label="Method" value={`${method.name} · ${method.eta}`} onEdit={() => setStep(1)} />
              </div>
            </>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse items-center justify-between gap-4 pt-4 sm:flex-row">
            {step > 0 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="flex items-center gap-1 text-sm text-font-light-muted hover:text-font"
              >
                <ChevronLeft className="size-4" /> Back to {STEPS[step - 1].toLowerCase()}
              </button>
            ) : (
              <button type="button" onClick={() => open("cart")} className="flex items-center gap-1 text-sm text-font-light-muted hover:text-font">
                <ChevronLeft className="size-4" /> Back to cart
              </button>
            )}
            <Button
              type="submit"
              loading={placing}
              disabled={step === STEPS.length - 1 && !bank}
              className="w-full sm:w-auto sm:min-w-48"
            >
              {step < STEPS.length - 1 ? `Continue to ${STEPS[step + 1].toLowerCase()}` : `Place order · ${formatPrice(total)}`}
            </Button>
          </div>
        </form>
      </div>

      <OrderSummary items={items} subtotal={subtotal} shipping={shipping} tax={tax} total={total} />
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
        <div key={row.label} className="flex items-center gap-3 px-4 py-2.5">
          <dt className="w-32 shrink-0 text-font-light-muted">{row.label}</dt>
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
    <div className="flex items-center gap-4 rounded-xl border border-font-light px-4 py-3 text-sm">
      <span className="w-16 shrink-0 text-font-light-muted">{label}</span>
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
  tax,
  total,
}: {
  items: CartItem[];
  subtotal: number;
  shipping: number;
  tax: number;
  total: number;
}) {
  return (
    <aside className="border-t border-font-light bg-font-light/20 p-6 md:border-t-0 md:border-l md:p-8">
      <h3 className="font-title text-lg">Order summary</h3>
      <ul className="mt-5 space-y-4">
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
        <Row label="Estimated tax" value={formatPrice(tax)} />
        <div className="flex justify-between border-t border-font-light pt-3 text-base font-semibold">
          <dt>Total</dt>
          <dd>{formatPrice(total)}</dd>
        </div>
      </dl>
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
