"use client";

import { AlertTriangle, Check, Clock, Copy, Mail, MapPin, Phone, Store } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { BankDetails, PickupLocation } from "@/lib/types";
import { cn, formatPrice } from "@/lib/utils";

/** Bold reminder to use the order/booking ID as the transfer reference. */
export function ReferenceNotice({ id, kind, className }: { id: string; kind: "order" | "booking"; className?: string }) {
  return (
    <div
      role="note"
      className={cn("flex gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-950", className)}
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold">
          Use your {kind} ID as the transfer reference:
          <span className="mx-1 inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 font-bold tracking-wide tabular-nums break-all">
            {id}
          </span>
          <CopyButton value={id} label={`${kind} ID`} />
        </p>
        <p className="mt-1 text-xs text-amber-900">
          Type it in the transfer&apos;s reference (narration) field, so we can match your payment to your {kind}. Payments without
          it can take much longer to confirm.
        </p>
      </div>
    </div>
  );
}

/** The admin's bank account plus the amount to send, each with a copy button. */
export function TransferDetails({
  bank,
  amount,
  reference,
  className,
}: {
  bank: BankDetails;
  amount: number;
  /** The order or booking ID to use as the transfer reference. */
  reference?: string;
  className?: string;
}) {
  const rows: { label: string; value: string; copy?: string; strong?: boolean; highlight?: boolean }[] = [
    { label: "Amount", value: formatPrice(amount), copy: String(amount), strong: true },
    { label: "Bank", value: bank.bankName },
    { label: "Account number", value: bank.accountNumber, copy: bank.accountNumber, strong: true },
    { label: "Account name", value: bank.accountName },
    ...(reference ? [{ label: "Reference", value: reference, copy: reference, strong: true, highlight: true }] : []),
  ];

  return (
    <dl className={cn("divide-y divide-font-light rounded-xl border border-font-light bg-font-light/20 text-sm", className)}>
      {rows.map((row) => (
        <div
          key={row.label}
          className={cn(
            "flex items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4 sm:py-2.5",
            row.highlight && "rounded-b-xl bg-amber-50",
          )}
        >
          <dt className={cn("w-24 shrink-0 text-xs text-font-light-muted sm:w-32 sm:text-sm", row.highlight && "font-semibold text-amber-900")}>
            {row.label}
          </dt>
          <dd className={cn("min-w-0 flex-1 break-words", row.strong && "font-semibold tabular-nums")}>{row.value}</dd>
          {row.copy && <CopyButton value={row.copy} label={row.label} />}
        </div>
      ))}
    </dl>
  );
}

export function CopyButton({ value, label }: { value: string; label: string }) {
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
      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 align-middle text-xs font-normal text-secondary transition hover:bg-font-light/50"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/** The shop's address and contact details (store pickup / office visits, set in Admin → Settings). */
export function ShopLocationDetails({
  location,
  title,
  children,
  className,
}: {
  location: PickupLocation;
  title: string;
  /** Short explanation under the title. */
  children?: ReactNode;
  className?: string;
}) {
  const rows = [
    { icon: MapPin, label: "Address", value: location.address },
    { icon: Phone, label: "Phone", value: location.phone, href: `tel:${location.phone.replace(/[^\d+]/g, "")}` },
    ...(location.email ? [{ icon: Mail, label: "Email", value: location.email, href: `mailto:${location.email}` }] : []),
    ...(location.hours ? [{ icon: Clock, label: "Opening hours", value: location.hours }] : []),
  ];

  return (
    <section className={cn("rounded-xl border border-font-light p-4 text-sm", className)}>
      <h4 className="flex items-center gap-2 font-medium">
        <Store className="size-4" /> {title}
      </h4>
      {children && <p className="mt-1 text-xs text-font-light-muted">{children}</p>}
      <dl className="mt-3 space-y-2">
        {rows.map(({ icon: Icon, label, value, href }) => (
          <div key={label} className="flex items-start gap-2.5">
            <Icon className="mt-0.5 size-4 shrink-0 text-font-light-muted" aria-hidden />
            <dt className="sr-only">{label}</dt>
            <dd className="min-w-0 break-words">
              {href ? (
                <a href={href} className="text-secondary hover:underline">
                  {value}
                </a>
              ) : (
                value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
