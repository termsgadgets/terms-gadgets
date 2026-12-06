"use client";

import { CircleCheckBig, Clock, House, Info, Store } from "lucide-react";
import { useMemo, useState } from "react";
import { createBookingAction } from "@/app/actions/bookings";
import { isActionError } from "@/lib/actions";
import {
  availableTimeSlots,
  formatBookingSlot,
  formatBookingTime,
  lagosToday,
  lastBookableDay,
  unavailableReason,
} from "@/lib/booking-dates";
import { BOOKING_TIME_SLOTS, SERVICE_MODE_LABELS } from "@/lib/constants";
import type { Service, ServiceMode, StoreSettings } from "@/lib/types";
import { cn, formatServicePrice } from "@/lib/utils";
import { CopyButton, ShopLocationDetails } from "../payment-details";
import { useUI } from "../providers";
import { Calendar } from "../ui/calendar";
import { Button, Field } from "../ui/form";
import { Modal } from "../ui/modal";
import { SavedAddressPicker } from "./checkout-modal";

export function BookingModal({ settings }: { settings: StoreSettings }) {
  const { modal, close, bookingService } = useUI();
  return (
    <Modal
      open={modal === "booking" && !!bookingService}
      onClose={close}
      title="Book a service"
      className="w-[min(96vw,44rem)] max-md:h-dvh max-md:max-h-dvh max-md:w-full max-md:max-w-full max-md:rounded-none"
    >
      {/* Keyed by service, so booking another service starts a fresh form. */}
      {bookingService && <BookingBody key={bookingService.id} service={bookingService} settings={settings} />}
    </Modal>
  );
}

const MODE_DETAILS: Record<ServiceMode, { icon: typeof House; title: string; description: string }> = {
  home: {
    icon: House,
    title: "Come to me",
    description: "We'll come to your home or office. A visit fee for your area is added when we confirm.",
  },
  office: {
    icon: Store,
    title: "I'll come to you",
    description: "Visit our office at your booking time. No extra charge.",
  },
};

type Address = { name?: string; address?: string; city?: string; region?: string; phone?: string };

function BookingBody({ service, settings }: { service: Service; settings: StoreSettings }) {
  const { user, open, close } = useUI();
  // Office visits need the office address (the store pickup address in Admin → Settings).
  const modes = service.modes.filter((m) => m !== "office" || !!settings.pickup);
  const [mode, setMode] = useState<ServiceMode | null>(modes.length === 1 ? modes[0] : null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<Address>({});
  const [addressKey, setAddressKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<{ message: string; path?: string } | null>(null);
  const [booked, setBooked] = useState<{ bookingNumber: string; email: string } | null>(null);

  const today = useMemo(() => lagosToday(), []);
  const slots = date ? availableTimeSlots(date) : [];

  if (booked) {
    return (
      <div className="mx-auto max-w-md px-6 py-12 text-center">
        <CircleCheckBig className="mx-auto size-14 text-secondary" />
        <h3 className="mt-5 font-title text-2xl">Booking request sent</h3>
        <p className="mt-3 text-sm text-font-light-muted">
          We&apos;ll check that we&apos;re available and email <strong className="text-font">{booked.email}</strong> to confirm,
          with the final price. <strong className="text-font">You don&apos;t need to pay anything yet.</strong>
        </p>
        <div className="mt-6 rounded-xl border border-font-light bg-font-light/20 px-4 py-3">
          <p className="text-xs text-font-light-muted">Your booking ID</p>
          <p className="mt-1 flex items-center justify-center gap-1 text-lg font-bold tracking-wide tabular-nums">
            {booked.bookingNumber} <CopyButton value={booked.bookingNumber} label="booking ID" />
          </p>
        </div>
        <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm font-semibold text-amber-950">
          Once we confirm, pay by bank transfer using this booking ID as the transfer reference, so we can match your payment.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="outline" onClick={() => open("auth", { account: { section: "bookings" } })}>
            View my bookings
          </Button>
          <Button onClick={close}>Done</Button>
        </div>
      </div>
    );
  }

  if (modes.length === 0) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-sm text-font-light-muted">This service can&apos;t be booked online right now. Please contact us instead.</p>
        <Button className="mt-6" onClick={close}>
          Back to shop
        </Button>
      </div>
    );
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!mode) return setError({ message: "Choose where you'd like the service.", path: "mode" });
    if (!date) return setError({ message: "Pick a date on the calendar.", path: "date" });
    if (!time || !slots.includes(time)) return setError({ message: "Pick a time.", path: "time" });

    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const base = {
      serviceId: service.id,
      date,
      time,
      name: data.name,
      phone: data.phone,
      email: data.email,
      notes: data.notes,
    };
    setSending(true);
    setError(null);
    createBookingAction(
      mode === "home"
        ? { ...base, mode, address: { address: data.address, city: data.city, region: data.region } }
        : { ...base, mode },
    )
      .then((result) => {
        if (isActionError(result)) {
          if (result.path === "auth") open("auth", { authView: "login", then: "booking", service });
          else setError({ message: result.error, path: result.path });
          return;
        }
        setBooked({ bookingNumber: result.bookingNumber, email: data.email });
      })
      .catch(() => setError({ message: "We couldn't send your booking. Please try again." }))
      .finally(() => setSending(false));
  }

  const stepTitle = (n: number, text: string) => (
    <h3 className="flex items-center gap-2.5 font-title text-lg">
      <span className="flex size-6 items-center justify-center rounded-full bg-primary font-sans text-xs text-white">{n}</span>
      {text}
    </h3>
  );

  return (
    <form onSubmit={submit} noValidate className="space-y-7 px-5 pt-5 pb-6 md:px-8 md:py-7">
      {/* The service being booked. */}
      <div className="rounded-xl border border-font-light bg-font-light/20 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <p className="font-medium">{service.title}</p>
          <p className="shrink-0 text-sm font-semibold tabular-nums">{formatServicePrice(service)}</p>
        </div>
        {service.duration && (
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-font-light-muted">
            <Clock className="size-3.5" /> {service.duration}
          </p>
        )}
      </div>

      {/* 1. Where */}
      <fieldset className="space-y-3">
        <legend className="mb-3">{stepTitle(1, "Where would you like it done?")}</legend>
        {modes.length > 1 ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {modes.map((m) => {
              const { icon: Icon, title, description } = MODE_DETAILS[m];
              return (
                <label
                  key={m}
                  className="flex cursor-pointer gap-3 rounded-xl border border-font-light px-4 py-3 transition has-checked:border-primary has-checked:bg-font-light/20"
                >
                  <input
                    type="radio"
                    name="mode"
                    value={m}
                    checked={mode === m}
                    onChange={() => setMode(m)}
                    className="mt-0.5 size-4 shrink-0 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <Icon className="size-4" /> {title}
                    </span>
                    <span className="mt-1 block text-xs text-font-light-muted">{description}</span>
                  </span>
                </label>
              );
            })}
          </div>
        ) : (
          <p className="flex items-start gap-2 rounded-xl border border-font-light px-4 py-3 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-font-light-muted" />
            <span>
              This service is only offered <strong>{modes[0] === "home" ? "as a home service" : "at our office"}</strong>.{" "}
              <span className="text-font-light-muted">{MODE_DETAILS[modes[0]].description}</span>
            </span>
          </p>
        )}
        {error?.path === "mode" && <p className="text-xs text-red-600">{error.message}</p>}

        {mode === "home" && (
          <div className="space-y-4 pt-1">
            <p className="text-sm font-medium">Where should we come?</p>
            {user && (
              <SavedAddressPicker
                onPick={(a) => {
                  setPrefill({ name: a.name, address: a.address, city: a.city, region: a.region, phone: a.phone });
                  setAddressKey((k) => k + 1);
                }}
              />
            )}
            <div key={addressKey} className="space-y-4">
              <Field label="Address" name="address" autoComplete="street-address" required maxLength={200} defaultValue={prefill.address} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="City" name="city" autoComplete="address-level2" required maxLength={120} defaultValue={prefill.city} />
                <Field label="State" name="region" autoComplete="address-level1" required maxLength={120} defaultValue={prefill.region} />
              </div>
            </div>
          </div>
        )}
        {mode === "office" && settings.pickup && (
          <ShopLocationDetails location={settings.pickup} title="Our office">
            You&apos;ll come to us at your booking time.
          </ShopLocationDetails>
        )}
      </fieldset>

      {/* 2. When */}
      <fieldset>
        <legend className="mb-3">{stepTitle(2, "When suits you?")}</legend>
        <div className="flex flex-col gap-6 sm:flex-row">
          <Calendar
            selected={date ? [date] : []}
            onSelect={(d) => {
              setDate(d);
              if (time && !availableTimeSlots(d).includes(time)) setTime(null);
              if (error?.path === "date") setError(null);
            }}
            min={today}
            max={lastBookableDay(today)}
            today={today}
            disabledReason={(d) => unavailableReason(d, settings.blockedDates)}
            className="sm:w-72"
          />
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-sm font-medium">Time</p>
            {date ? (
              <div className="grid grid-cols-3 gap-2">
                {BOOKING_TIME_SLOTS.map((slot) => {
                  const available = slots.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!available}
                      aria-pressed={time === slot}
                      onClick={() => {
                        setTime(slot);
                        if (error?.path === "time") setError(null);
                      }}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-sm tabular-nums transition",
                        time === slot ? "border-primary bg-primary text-white" : "border-font-light hover:border-primary",
                        !available && "cursor-not-allowed text-font-muted line-through opacity-50 hover:border-font-light",
                      )}
                    >
                      {formatBookingTime(slot)}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-font-light-muted">Pick a date first. Greyed-out days aren&apos;t available.</p>
            )}
            {date && time && (
              <p className="mt-4 rounded-lg bg-font-light/30 px-3 py-2 text-sm">
                <strong>{formatBookingSlot(date, time)}</strong>
              </p>
            )}
            <p className="mt-2 text-xs text-font-light-muted">Times are in Nigerian time (WAT).</p>
          </div>
        </div>
        {(error?.path === "date" || error?.path === "time") && <p className="mt-2 text-xs text-red-600">{error.message}</p>}
      </fieldset>

      {/* 3. Who */}
      <fieldset className="space-y-4">
        <legend className="mb-3">{stepTitle(3, "Your details")}</legend>
        <div key={addressKey} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="name" autoComplete="name" required maxLength={100} defaultValue={prefill.name ?? user?.name} />
          <Field label="Phone" name="phone" type="tel" autoComplete="tel" required maxLength={30} defaultValue={prefill.phone} />
        </div>
        <Field label="Email" name="email" type="email" autoComplete="email" required defaultValue={user?.email} />
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Anything we should know? (optional)</span>
          <textarea
            name="notes"
            rows={3}
            maxLength={1_000}
            placeholder="e.g. iPhone 13, cracked screen; or the gate code for your building"
            className="w-full rounded-lg border border-font-light bg-background px-3.5 py-2.5 text-sm outline-none transition placeholder:text-font-muted focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
        </label>
      </fieldset>

      <div className="space-y-2 rounded-xl bg-font-light/30 px-4 py-3 text-xs text-font-light-muted">
        <p className="font-medium text-font">What happens next</p>
        <ol className="list-decimal space-y-1 pl-4">
          <li>We confirm we&apos;re available, or suggest another date if we can&apos;t make it.</li>
          <li>
            We email you the final price{mode === "home" ? ", including the visit fee for your area," : ""} and our bank details.
          </li>
          <li>
            You pay by bank transfer before your booking date,{" "}
            <strong className="text-font">using your booking ID as the transfer reference</strong>.
          </li>
        </ol>
        <p>{SERVICE_MODE_LABELS[mode ?? modes[0]]} · No payment needed now.</p>
      </div>

      {error && !["mode", "date", "time"].includes(error.path ?? "") && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error.message}
        </p>
      )}

      <Button type="submit" loading={sending} className="w-full">
        Send booking request
      </Button>
    </form>
  );
}
