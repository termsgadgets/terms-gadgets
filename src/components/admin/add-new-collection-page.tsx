"use client";

import { createCollectionAction, updateCollectionAction } from "@/app/actions/collections";
import { isActionError } from "@/lib/actions";
import { useResetOnLeave, useUploadTracker, type UploadTracker } from "@/lib/use-upload-tracker";
import type { AdminCollection } from "@/lib/collection";
import { CheckCircle2, Loader2 } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import TextField from "../ui/text-field";
import ImageUpload from "./image-upload";

type Result = Awaited<ReturnType<typeof createCollectionAction>> | null;

const toSlug = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

/** While typing a slug by hand: keep allowed characters but don't trim a trailing hyphen yet. */
const cleanSlugInput = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 60);

/* ─────────────────────────────── Create ─────────────────────────────── */

export default function AddNewCollectionPage() {
  const uploads = useUploadTracker();
  // Empty again whenever the admin leaves (an image uploaded but not saved is deleted).
  const { resetKey } = useResetOnLeave(uploads);
  return <NewCollectionEditor key={resetKey} uploads={uploads} />;
}

function NewCollectionEditor({ uploads }: { uploads: UploadTracker }) {
  const [formKey, setFormKey] = useState(0);
  const [state, dispatch, pending] = useActionState<Result, FormData>(async (prev, formData) => {
    try {
      const result = await createCollectionAction(prev, formData);
      if (!isActionError(result)) {
        uploads.commit();
        setFormKey((k) => k + 1);
      }
      return result;
    } catch {
      return { error: "The collection couldn't be saved. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.collection : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-2xl px-1 pb-16 sm:px-4">
      {saved && <SavedBanner message={<><strong className="font-semibold">{saved.label}</strong> was created.</>} />}
      {error && !error.path && <ErrorBanner message={error.error} />}

      <CollectionForm
        key={formKey}
        uploads={uploads}
        pending={pending}
        error={error}
        onSubmit={(formData) => startTransition(() => dispatch(formData))}
      />
    </div>
  );
}

/* ──────────────────────────────── Edit ──────────────────────────────── */

export function EditCollectionPage({ collection }: { collection: AdminCollection }) {
  const uploads = useUploadTracker();
  // Leaving without saving drops the changes (and deletes an image uploaded meanwhile).
  const { resetKey } = useResetOnLeave(uploads);
  return <CollectionEditor key={resetKey} collection={collection} uploads={uploads} />;
}

function CollectionEditor({ collection, uploads }: { collection: AdminCollection; uploads: UploadTracker }) {
  const [state, dispatch, pending] = useActionState<Result, FormData>(async (prev, formData) => {
    try {
      const result = await updateCollectionAction(prev, formData);
      if (!isActionError(result)) uploads.commit();
      return result;
    } catch {
      return { error: "The changes couldn't be saved. Please check your connection and try again." };
    }
  }, null);

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.collection : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-2xl px-1 pb-16 sm:px-4">
      {saved && (
        <SavedBanner
          message={
            <>
              Changes to <strong className="font-semibold">{saved.label}</strong> were saved
              {collection.productCount > 0 && ` and applied to its ${collection.productCount} product${collection.productCount === 1 ? "" : "s"}`}.
            </>
          }
        />
      )}
      {error && !error.path && <ErrorBanner message={error.error} />}

      <CollectionForm
        collection={collection}
        uploads={uploads}
        pending={pending}
        error={error}
        onSubmit={(formData) => startTransition(() => dispatch(formData))}
      />
    </div>
  );
}

/* ─────────────────────────────── Shared ─────────────────────────────── */

function SavedBanner({ message }: { message: React.ReactNode }) {
  return (
    <div
      role="status"
      className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
    >
      <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
      <p className="flex-1">{message}</p>
      <Link href="/admin/collections" className="font-medium underline underline-offset-4">
        All collections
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

function CollectionForm({
  collection,
  uploads,
  pending,
  error,
  onSubmit,
}: {
  /** Present when editing: pre-fills the form. */
  collection?: AdminCollection;
  uploads: UploadTracker;
  pending: boolean;
  error: { error: string; path?: string } | null;
  onSubmit: (formData: FormData) => void;
}) {
  const editing = !!collection;
  const [label, setLabel] = useState(collection?.label ?? "");
  const [slug, setSlug] = useState(collection?.slug ?? "");
  // When editing, the slug is already chosen: don't regenerate it from the name.
  const [slugEdited, setSlugEdited] = useState(editing);
  const [mediaUrl, setMediaUrl] = useState(collection?.mediaUrl ?? "");
  const [uploadGeneration] = useState(uploads.generation);
  const [uploading, setUploading] = useState(false);
  const fieldError = (path: string) => (error?.path === path ? error.error : undefined);
  const busy = pending || uploading;
  const slugChanged = editing && slug !== collection.slug;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {collection && <input type="hidden" name="id" value={collection.id} />}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-title text-3xl">{editing ? "Edit collection" : "Add collection"}</h1>
          <p className="mt-1 text-sm text-stone-500">
            {editing
              ? `${collection.productCount} product${collection.productCount === 1 ? "" : "s"} in this collection.`
              : "Group related products so shoppers can browse them together."}
          </p>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-60"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {uploading ? "Uploading…" : pending ? "Saving…" : editing ? "Save changes" : "Save collection"}
        </button>
      </div>

      <section className="mt-6 flex flex-col gap-5 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm sm:flex-row">
        <div className="sm:w-40">
          <p className="mb-2 text-sm font-medium">Cover image</p>
          <ImageUpload
            folder="collections"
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
            id="label"
            name="label"
            placeholder="e.g. Budget Friendly"
            value={label}
            action={(v) => {
              setLabel(v);
              if (!slugEdited) setSlug(toSlug(v));
            }}
            error={fieldError("label")}
            extraProps={{ maxLength: 60, autoComplete: "off" }}
          />
          <TextField
            label="Slug"
            id="slug"
            name="slug"
            placeholder="budget-friendly"
            value={slug}
            action={(v) => {
              setSlugEdited(true);
              setSlug(cleanSlugInput(v));
            }}
            hint={
              slugChanged
                ? "Changing the slug updates every product in this collection. Links shared with the old slug will stop filtering."
                : "Used in links and filters. Lowercase letters, numbers and hyphens."
            }
            error={fieldError("slug")}
            extraProps={{ maxLength: 60, autoComplete: "off" }}
          />
        </div>
      </section>
    </form>
  );
}
