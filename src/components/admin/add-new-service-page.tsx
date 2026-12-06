"use client";

import { createServiceAction, updateServiceAction } from "@/app/actions/services";
import { isActionError } from "@/lib/actions";
import { useResetOnLeave, useUploadTracker, type UploadTracker } from "@/lib/use-upload-tracker";
import { SERVICE_MODE_LABELS, SERVICE_MODES } from "@/lib/constants";
import type { Service, ServiceMode } from "@/lib/types";
import { CURRENCY_SYMBOL, cn } from "@/lib/utils";
import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import TextField from "../ui/text-field";
import ImageUpload from "./image-upload";

type Result = Awaited<ReturnType<typeof createServiceAction>> | null;

const MODE_HINTS: Record<ServiceMode, string> = {
  home: "You go to the customer. You set the visit fee for their location when you accept the booking.",
  office: "The customer comes to you, at the store pickup address in Settings.",
};

/* ─────────────────────────────── Create ─────────────────────────────── */

export default function AddNewServicePage() {
  const uploads = useUploadTracker();
  // Empty again whenever the admin leaves (an image uploaded but not saved is deleted).
  const { resetKey } = useResetOnLeave(uploads);
  return <NewServiceEditor key={resetKey} uploads={uploads} />;
}

function NewServiceEditor({ uploads }: { uploads: UploadTracker }) {
  const [formKey, setFormKey] = useState(0);
  const [state, dispatch, pending] = useActionState<Result, FormData>(async (prev, formData) => {
    try {
      const result = await createServiceAction(prev, formData);
      if (!isActionError(result)) {
        uploads.commit();
        setFormKey((k) => k + 1);
      }
      return result;
    } catch {
      return { error: "The service couldn't be saved. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.service : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-2xl px-1 pb-16 sm:px-4">
      {saved && (
        <SavedBanner>
          <strong className="font-semibold">{saved.title}</strong> was added.
        </SavedBanner>
      )}
      {error && !error.path && <ErrorBanner message={error.error} />}

      <ServiceForm key={formKey} uploads={uploads} pending={pending} error={error} onSubmit={(formData) => startTransition(() => dispatch(formData))} />
    </div>
  );
}

/* ──────────────────────────────── Edit ──────────────────────────────── */

export function EditServicePage({ service }: { service: Service }) {
  const uploads = useUploadTracker();
  // Leaving without saving drops the changes (and deletes an image uploaded meanwhile).
  const { resetKey } = useResetOnLeave(uploads);
  return <ServiceEditor key={resetKey} service={service} uploads={uploads} />;
}

function ServiceEditor({ service, uploads }: { service: Service; uploads: UploadTracker }) {
  const [state, dispatch, pending] = useActionState<Result, FormData>(async (prev, formData) => {
    try {
      const result = await updateServiceAction(prev, formData);
      if (!isActionError(result)) uploads.commit();
      return result;
    } catch {
      return { error: "The changes couldn't be saved. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.service : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-2xl px-1 pb-16 sm:px-4">
      {saved && (
        <SavedBanner>
          Changes to <strong className="font-semibold">{saved.title}</strong> were saved. Existing bookings keep the price
          they were booked at.
        </SavedBanner>
      )}
      {error && !error.path && <ErrorBanner message={error.error} />}

      <ServiceForm service={service} uploads={uploads} pending={pending} error={error} onSubmit={(formData) => startTransition(() => dispatch(formData))} />
    </div>
  );
}

/* ─────────────────────────────── Shared ─────────────────────────────── */

function SavedBanner({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
    >
      <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
      <p className="flex-1">{children}</p>
      <Link href="/admin/services" className="font-medium underline underline-offset-4">
        All services
      </Link>
    </div>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </p>
  );
}

function ServiceForm({
  service,
  uploads,
  pending,
  error,
  onSubmit,
}: {
  /** Present when editing: pre-fills the form. */
  service?: Service;
  uploads: UploadTracker;
  pending: boolean;
  error: { error: string; path?: string } | null;
  onSubmit: (formData: FormData) => void;
}) {
  const editing = !!service;
  const [mediaUrl, setMediaUrl] = useState(service?.mediaUrl ?? "");
  const [uploadGeneration] = useState(uploads.generation);
  const [uploading, setUploading] = useState(false);
  const fieldError = (path: string) => (error?.path === path ? error.error : undefined);
  const busy = pending || uploading;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {service && <input type="hidden" name="id" value={service.id} />}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-title text-3xl">{editing ? "Edit service" : "Add service"}</h1>
          <p className="mt-1 text-sm text-stone-500">
            {editing ? "Changes apply to new bookings." : "Customers see this on the store and can book it."}
          </p>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {uploading ? "Uploading…" : pending ? "Saving…" : editing ? "Save changes" : "Save service"}
        </button>
      </div>

      <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm sm:flex-row">
        <div className="sm:w-40">
          <p className="mb-2 text-sm font-medium">Image</p>
          <ImageUpload
            folder="services"
            value={mediaUrl}
            onChange={(url) => {
              // A replaced or removed upload that was never saved is deleted from storage.
              if (url) uploads.add(url, uploadGeneration);
              if (url !== mediaUrl) uploads.release(mediaUrl);
              setMediaUrl(url);
            }}
            onUploadingChange={setUploading}
            label="Optional"
          />
          {fieldError("mediaUrl") && <p className="mt-1.5 text-xs text-red-600">{fieldError("mediaUrl")}</p>}
          <input type="hidden" name="mediaUrl" value={mediaUrl} />
        </div>

        <div className="flex flex-1 flex-col gap-5">
          <TextField
            label="Name"
            id="title"
            name="title"
            placeholder="e.g. Phone screen replacement"
            error={fieldError("title")}
            extraProps={{ maxLength: 120, autoComplete: "off", defaultValue: service?.title }}
          />
          <div className="flex flex-col gap-2">
            <label htmlFor="description" className="text-sm font-medium">
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={4}
              maxLength={2_000}
              defaultValue={service?.description}
              placeholder="What's included, what customers should bring or prepare…"
              aria-invalid={fieldError("description") ? true : undefined}
              className={cn(
                "w-full rounded-xl border border-stone-200 px-3 py-2.5 text-sm shadow outline-secondary placeholder:text-stone-400",
                fieldError("description") && "border-red-400",
              )}
            />
            {fieldError("description") && <p className="text-xs text-red-600">{fieldError("description")}</p>}
          </div>
        </div>
      </section>

      <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm">
        <h2 className="font-title text-lg">Price and duration</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Price"
            id="price"
            name="price"
            prefix={CURRENCY_SYMBOL}
            placeholder="15,000"
            error={fieldError("price")}
            extraProps={{ inputMode: "decimal", autoComplete: "off", defaultValue: service?.price }}
          />
          <TextField
            label="Duration (optional)"
            id="duration"
            name="duration"
            placeholder="e.g. About 1 hour"
            error={fieldError("duration")}
            extraProps={{ maxLength: 60, autoComplete: "off", defaultValue: service?.duration }}
          />
        </div>
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" name="priceFrom" defaultChecked={service?.priceFrom} className="mt-0.5 size-4 accent-primary" />
          <span>
            <span className="font-medium">The price depends on the job</span>
            <span className="block text-xs text-stone-500">
              Shown as &ldquo;From {CURRENCY_SYMBOL}…&rdquo;. You set the final price when you accept each booking.
            </span>
          </span>
        </label>
      </section>

      <section className="mt-6 flex flex-col gap-4 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm">
        <div>
          <h2 className="font-title text-lg">Where can it be done?</h2>
          <p className="mt-0.5 text-sm text-stone-500">Customers only see the options you tick here.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {SERVICE_MODES.map((mode) => (
            <label
              key={mode}
              className="flex cursor-pointer gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm transition has-checked:border-primary has-checked:bg-stone-50"
            >
              <input
                type="checkbox"
                name="modes"
                value={mode}
                defaultChecked={service ? service.modes.includes(mode) : true}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>
                <span className="font-medium">{SERVICE_MODE_LABELS[mode]}</span>
                <span className="mt-0.5 block text-xs text-stone-500">{MODE_HINTS[mode]}</span>
              </span>
            </label>
          ))}
        </div>
        {fieldError("modes") && <p className="text-xs text-red-600">{fieldError("modes")}</p>}
      </section>

      <section className="mt-6 flex flex-col gap-4 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm">
        <h2 className="font-title text-lg">Visibility</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["active", "Shown", "Customers can see and book it."],
              ["hidden", "Hidden", "Kept here, but not shown on the store."],
            ] as const
          ).map(([value, label, hint]) => (
            <label
              key={value}
              className="flex cursor-pointer gap-3 rounded-xl border border-stone-200 px-4 py-3 text-sm transition has-checked:border-primary has-checked:bg-stone-50"
            >
              <input
                type="radio"
                name="status"
                value={value}
                defaultChecked={(service?.status ?? "active") === value}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>
                <span className="font-medium">{label}</span>
                <span className="mt-0.5 block text-xs text-stone-500">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </section>
    </form>
  );
}
