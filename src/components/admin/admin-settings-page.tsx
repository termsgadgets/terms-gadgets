"use client";

import { changePasswordAction } from "@/app/actions/auth";
import { updateStoreSettingsAction } from "@/app/actions/settings";
import { isActionError } from "@/lib/actions";
import { addDays, formatBookingDate, lagosToday } from "@/lib/booking-dates";
import { BOOKING_WINDOW_DAYS, MAX_DELIVERY_DAYS } from "@/lib/constants";
import type { DeliveryOption, StoreSettings } from "@/lib/types";
import { CURRENCY_SYMBOL, formatDeliveryEta } from "@/lib/utils";
import { CalendarX2, CheckCircle2, KeyRound, Landmark, Loader2, Store, Truck, X } from "lucide-react";
import { startTransition, useActionState, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Calendar } from "../ui/calendar";
import TextField from "../ui/text-field";

type Result = Awaited<ReturnType<typeof updateStoreSettingsAction>> | null;
type PasswordResult = Awaited<ReturnType<typeof changePasswordAction>> | null;

const DESCRIPTIONS: Record<string, string> = {
  standard: "The everyday option. Free above the amount set below, if any.",
  express: "The faster option. Always charged at this price.",
};

export default function AdminSettingsPage({ settings }: { settings: StoreSettings }) {
  const [state, dispatch, pending] = useActionState<Result, FormData>(async (prev, formData) => {
    try {
      return await updateStoreSettingsAction(prev, formData);
    } catch {
      return { error: "The settings couldn't be saved. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return (
    <div className="mx-auto mt-6 w-full max-w-3xl px-1 pb-16 sm:px-4">
      <form onSubmit={handleSubmit} noValidate>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-title text-3xl">Settings</h1>
            <p className="mt-1 text-sm text-stone-500">How your store charges and delivers.</p>
          </div>
          <button
            type="submit"
            disabled={pending}
            className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {pending ? "Saving…" : "Save settings"}
          </button>
        </div>

        {saved && (
          <p
            role="status"
            className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
            Saved. New orders use these settings; existing orders keep what they were charged.
          </p>
        )}
        {error && !error.path && (
          <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error.error}
          </p>
        )}

        <Section
          icon={<Truck className="size-5" />}
          title="Delivery"
          description="Prices and timelines shoppers see at checkout."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {settings.delivery.map((option) => (
              <div key={option.id} className="flex flex-col gap-4 rounded-xl border border-stone-200 p-4">
                <div>
                  <p className="font-medium">{option.name} delivery</p>
                  <p className="mt-0.5 text-xs text-stone-500">{DESCRIPTIONS[option.id]}</p>
                </div>
                <TextField
                  label="Price"
                  id={`${option.id}Price`}
                  name={`${option.id}Price`}
                  prefix={CURRENCY_SYMBOL}
                  placeholder="5,000"
                  hint="Use 0 for free delivery."
                  extraProps={{ inputMode: "decimal", autoComplete: "off", defaultValue: option.price }}
                />
                <TimelinePicker option={option} />
                {error?.path === option.id && <p className="-mt-2 text-xs text-red-600">{error.error}</p>}
              </div>
            ))}
          </div>
          <div className="sm:max-w-[calc(50%-0.5rem)]">
            <TextField
              label="Free standard delivery from"
              id="freeShippingThreshold"
              name="freeShippingThreshold"
              prefix={CURRENCY_SYMBOL}
              placeholder="Off"
              hint="Orders at or above this subtotal get standard delivery free. Leave empty to turn free delivery off."
              error={error?.path === "freeShippingThreshold" ? error.error : undefined}
              extraProps={{
                inputMode: "decimal",
                autoComplete: "off",
                defaultValue: settings.freeShippingThreshold ?? "",
              }}
            />
          </div>
        </Section>

        <Section
          icon={<Landmark className="size-5" />}
          title="Bank transfer"
          description="The account customers pay into. It's shown at checkout with the amount to send and included in the order confirmation email. Mark an order as Paid once the money arrives."
        >
          {!settings.bank && (
            <p className="-mt-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              No account yet. Customers can&apos;t place orders until you add one.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Bank name"
              id="bankName"
              name="bankName"
              placeholder="e.g. GTBank"
              error={error?.path === "bankName" ? error.error : undefined}
              extraProps={{ maxLength: 80, autoComplete: "off", defaultValue: settings.bank?.bankName }}
            />
            <TextField
              label="Account number"
              id="accountNumber"
              name="accountNumber"
              placeholder="10 digits"
              error={error?.path === "accountNumber" ? error.error : undefined}
              extraProps={{ inputMode: "numeric", maxLength: 13, autoComplete: "off", defaultValue: settings.bank?.accountNumber }}
            />
          </div>
          <TextField
            label="Account name"
            id="accountName"
            name="accountName"
            placeholder="e.g. Terms Gadgets Ltd"
            hint="Clear all three fields to remove the account."
            error={error?.path === "accountName" ? error.error : undefined}
            extraProps={{ maxLength: 100, autoComplete: "off", defaultValue: settings.bank?.accountName }}
          />
        </Section>

        <Section
          icon={<Store className="size-5" />}
          title="Store pickup"
          description="Lets customers collect their order from your shop for free instead of having it delivered. After ordering, they're shown these details so they can reach you and find the shop."
        >
          {!settings.pickup && (
            <p className="-mt-1 rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-600">
              Pickup is off. Add an address and phone number to offer it at checkout.
            </p>
          )}
          <TextField
            label="Pickup address"
            id="pickupAddress"
            name="pickupAddress"
            placeholder="e.g. Shop 12, Computer Village, Ikeja, Lagos"
            error={error?.path === "pickupAddress" ? error.error : undefined}
            extraProps={{ maxLength: 300, autoComplete: "off", defaultValue: settings.pickup?.address }}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Phone number"
              id="pickupPhone"
              name="pickupPhone"
              type="tel"
              placeholder="e.g. 0803 123 4567"
              error={error?.path === "pickupPhone" ? error.error : undefined}
              extraProps={{ maxLength: 30, autoComplete: "off", defaultValue: settings.pickup?.phone }}
            />
            <TextField
              label="Email (optional)"
              id="pickupEmail"
              name="pickupEmail"
              type="email"
              placeholder="e.g. hello@termsgadgets.com"
              error={error?.path === "pickupEmail" ? error.error : undefined}
              extraProps={{ maxLength: 255, autoComplete: "off", defaultValue: settings.pickup?.email }}
            />
          </div>
          <TextField
            label="Opening hours (optional)"
            id="pickupHours"
            name="pickupHours"
            placeholder="e.g. Mon–Sat, 9am–6pm"
            hint="Clear every field to stop offering pickup."
            error={error?.path === "pickupHours" ? error.error : undefined}
            extraProps={{ maxLength: 120, autoComplete: "off", defaultValue: settings.pickup?.hours }}
          />
        </Section>

        <BlockedDatesSection initial={settings.blockedDates} error={error?.path === "blockedDates" ? error.error : undefined} />
      </form>

      <ChangePasswordForm />
    </div>
  );
}

/** Separate form: it saves on its own, not with the store settings. */
function ChangePasswordForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, dispatch, pending] = useActionState<PasswordResult, FormData>(async (prev, formData) => {
    try {
      const result = await changePasswordAction(prev, formData);
      // Clear the fields once the new password is saved.
      if (!isActionError(result)) formRef.current?.reset();
      return result;
    } catch {
      return { error: "Your password couldn't be changed. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state);
  const fieldError = (path: string) => (error?.path === path ? error.error : undefined);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => dispatch(formData));
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} noValidate>
      <Section
        icon={<KeyRound className="size-5" />}
        title="Change password"
        description="The password you use to sign in to the admin. You'll stay signed in on this device."
      >
        {saved && (
          <p
            role="status"
            className="-mt-1 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
            Password changed. Use the new one next time you sign in.
          </p>
        )}
        {error && !error.path && (
          <p role="alert" className="-mt-1 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error.error}
          </p>
        )}
        <div className="sm:max-w-[calc(50%-0.5rem)]">
          <TextField
            label="Current password"
            type="password"
            id="current"
            name="current"
            error={fieldError("current")}
            extraProps={{ autoComplete: "current-password", maxLength: 128 }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="New password"
            type="password"
            id="password"
            name="password"
            hint="At least 8 characters."
            error={fieldError("password")}
            extraProps={{ autoComplete: "new-password", maxLength: 128 }}
          />
          <TextField
            label="Confirm new password"
            type="password"
            id="confirm"
            name="confirm"
            error={fieldError("confirm")}
            extraProps={{ autoComplete: "new-password", maxLength: 128 }}
          />
        </div>
        <div>
          <button
            type="submit"
            disabled={pending}
            className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {pending ? "Updating…" : "Update password"}
          </button>
        </div>
      </Section>
    </form>
  );
}

const DAY_CHOICES = Array.from({ length: MAX_DELIVERY_DAYS + 1 }, (_, n) => n);
const dayLabel = (n: number) => (n === 0 ? "Same day" : `${n} business day${n === 1 ? "" : "s"}`);

/** Delivery window as two selects (business days), so the timeline can't be mistyped. */
function TimelinePicker({ option }: { option: DeliveryOption }) {
  const [minDays, setMinDays] = useState(option.minDays);
  const [maxDays, setMaxDays] = useState(option.maxDays);

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">Timeline</legend>
      <div className="grid grid-cols-2 gap-3">
        <DaySelect
          label="From"
          id={`${option.id}MinDays`}
          value={minDays}
          choices={DAY_CHOICES}
          onChange={(n) => {
            setMinDays(n);
            // Keep the window valid: "To" moves up with "From".
            if (maxDays < n) setMaxDays(n);
          }}
        />
        <DaySelect
          label="To"
          id={`${option.id}MaxDays`}
          value={maxDays}
          choices={DAY_CHOICES.filter((n) => n >= minDays)}
          onChange={setMaxDays}
        />
      </div>
      <p className="text-xs text-stone-500">
        Shoppers see: <span className="font-medium text-stone-700">{formatDeliveryEta(minDays, maxDays)}</span>
      </p>
    </fieldset>
  );
}

function DaySelect({
  label,
  id,
  value,
  choices,
  onChange,
}: {
  label: string;
  id: string;
  value: number;
  choices: number[];
  onChange: (n: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-stone-500">
        {label}
      </label>
      <select
        id={id}
        name={id}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full rounded-xl border border-stone-200 bg-background px-3 text-sm shadow outline-secondary"
      >
        {choices.map((n) => (
          <option key={n} value={n}>
            {dayLabel(n)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Days customers can't book services: click days on the calendar to block or unblock them. */
function BlockedDatesSection({ initial, error }: { initial: string[]; error?: string }) {
  const today = lagosToday();
  // Past days no longer matter; they're dropped when the settings are saved.
  const [blocked, setBlocked] = useState(() => initial.filter((d) => d >= today));
  const toggle = (date: string) =>
    setBlocked((days) => (days.includes(date) ? days.filter((d) => d !== date) : [...days, date].sort()));

  return (
    <Section
      icon={<CalendarX2 className="size-5" />}
      title="Booking availability"
      description="Click the days you're not available for services (holidays, days off). Customers can't pick those days when booking. Click a day again to unblock it."
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
        <Calendar
          selected={blocked}
          struck={blocked}
          onSelect={toggle}
          min={today}
          max={addDays(today, BOOKING_WINDOW_DAYS)}
          today={today}
          className="sm:w-72"
        />
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-sm font-medium">Blocked days ({blocked.length})</p>
          {blocked.length === 0 ? (
            <p className="text-sm text-stone-500">None. Customers can book any day up to {BOOKING_WINDOW_DAYS} days ahead.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {blocked.map((date) => (
                <li key={date}>
                  <button
                    type="button"
                    onClick={() => toggle(date)}
                    aria-label={`Unblock ${formatBookingDate(date)}`}
                    className="flex items-center gap-1 rounded-full bg-red-50 py-1 pr-2 pl-3 text-xs text-red-700 transition hover:bg-red-100"
                  >
                    {formatBookingDate(date)} <X className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-stone-500">Remember to save the settings after changing these.</p>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      </div>
      {blocked.map((date) => (
        <input key={date} type="hidden" name="blockedDates" value={date} />
      ))}
    </Section>
  );
}

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-content-center rounded-full bg-stone-100 text-stone-600">{icon}</span>
        <div>
          <h2 className="font-title text-lg">{title}</h2>
          <p className="mt-0.5 text-sm text-stone-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
