"use client";

import {
  createProductAction,
  deleteProductAction,
  updateProductAction,
  type ProductMutationResult,
} from "@/app/actions/products";
import { isActionError } from "@/lib/actions";
import { PRODUCT_CATEGORIES } from "@/lib/constants";
import type { Collection, Product, ProductStatus } from "@/lib/types";
import { cn, CURRENCY_SYMBOL, customerPrice, formatPrice } from "@/lib/utils";
import { AddCircle, Gallery, Trash } from "iconsax-reactjs";
import { CheckCircle2, Eraser, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import Dropdown from "../ui/dropdown";
import ImageUpload, { ImageDropTile } from "./image-upload";
import { uploadImage, validateImageFile } from "@/lib/upload-image";
import { useResetOnLeave, useUploadTracker, type UploadTracker } from "@/lib/use-upload-tracker";
import TextField from "../ui/text-field";
import Textarea from "../ui/text-area";

const FORM_ID = "add-product";
const MAX_OPTIONS = 10;
const MAX_GALLERY_IMAGES = 12;
/** Gallery photos uploaded at the same time when several are picked. */
const UPLOAD_CONCURRENCY = 3;

type GalleryImage = { key: number; url: string; preview?: string };

const categoryOptions = PRODUCT_CATEGORIES.map((c) => ({ label: c.name, value: c.id }));

const statusOptions: { label: string; value: ProductStatus }[] = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
  { label: "Draft", value: "draft" },
];

const STATUS_HINTS: Record<ProductStatus, string> = {
  active: "Visible in the store and available to buy.",
  inactive: "Hidden from the store, kept for later.",
  draft: "Work in progress. Only admins can see it, and only the title is required.",
};

type OptionRow = { key: number; variantId?: string; mediaUrl: string; label: string; price: string };

const emptyRow = (key: number): OptionRow => ({ key, mediaUrl: "", label: "", price: "" });

/** Existing variants as editable rows ("Default" is the server's name for an unnamed single option). */
function toOptionRows(product: Product): OptionRow[] {
  if (product.variants.length === 0) return [emptyRow(0)];
  return product.variants.map((v, i) => ({
    key: i,
    variantId: v.id,
    mediaUrl: v.mediaUrl,
    label: v.label === "Default" ? "" : v.label,
    price: v.price != null ? String(v.price) : "",
  }));
}

const STATUS_MESSAGES: Record<ProductStatus, string> = {
  active: "is live in your store.",
  draft: "was saved as a draft.",
  inactive: "was saved (inactive, not visible in the store).",
};

/* ─────────────────────────────── Page ─────────────────────────────── */

export default function AddNewProductPage(props: { collections: Collection[] | null }) {
  const uploads = useUploadTracker();
  // Empty again whenever the admin leaves the page (or clicks "Clear all").
  const { resetKey, reset } = useResetOnLeave(uploads);

  return <NewProductEditor key={resetKey} collections={props.collections} uploads={uploads} onClear={reset} />;
}

function NewProductEditor(props: { collections: Collection[] | null; uploads: UploadTracker; onClear: () => void }) {
  const { uploads } = props;
  // Bumped after a successful save to remount (and so clear) the form, keeping the success message.
  const [formKey, setFormKey] = useState(0);

  const [state, dispatch, pending] = useActionState<ProductMutationResult | null, FormData>(
    async (prev, formData) => {
      try {
        const result = await createProductAction(prev, formData);
        if (!isActionError(result)) {
          uploads.commit();
          setFormKey((k) => k + 1);
        }
        return result;
      } catch {
        return { error: "The product couldn't be saved. Please check your connection and try again." };
      }
    },
    null,
  );

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.product : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-6xl px-1 pb-16 sm:px-4">
      {saved && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
          <p className="flex-1">
            <strong className="font-semibold">{saved.title}</strong> {STATUS_MESSAGES[saved.status]}
          </p>
          {saved.status === "active" && (
            <Link href="/" className="font-medium underline underline-offset-4">
              View store
            </Link>
          )}
          <Link href="/admin/products" className="font-medium underline underline-offset-4">
            All products
          </Link>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error.error}
        </p>
      )}

      <ProductForm
        key={formKey}
        collections={props.collections}
        uploads={uploads}
        pending={pending}
        error={error}
        onSubmit={(formData) => startTransition(() => dispatch(formData))}
        headerActions={<ClearFormButton onClear={props.onClear} disabled={pending} />}
      />
    </div>
  );
}

/* ─────────────────────────────── Edit ─────────────────────────────── */

export function EditProductPage(props: { product: Product; collections: Collection[] | null }) {
  const uploads = useUploadTracker();
  // Leaving without saving drops the changes (and deletes photos uploaded meanwhile).
  const { resetKey } = useResetOnLeave(uploads);
  return <ProductEditor key={resetKey} {...props} uploads={uploads} />;
}

function ProductEditor({
  product,
  collections,
  uploads,
}: {
  product: Product;
  collections: Collection[] | null;
  uploads: UploadTracker;
}) {
  const [state, dispatch, pending] = useActionState<ProductMutationResult | null, FormData>(
    async (prev, formData) => {
      try {
        const result = await updateProductAction(prev, formData);
        if (!isActionError(result)) uploads.commit();
        return result;
      } catch {
        return { error: "The changes couldn't be saved. Please check your connection and try again." };
      }
    },
    null,
  );

  const error = state && isActionError(state) ? state : null;
  const saved = state && !isActionError(state) ? state.product : null;

  return (
    <div className="mx-auto mt-6 w-full max-w-6xl px-1 pb-16 sm:px-4">
      {saved && (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
          <p className="flex-1">
            Changes saved. <strong className="font-semibold">{saved.title}</strong> {STATUS_MESSAGES[saved.status]}
          </p>
          <Link href="/admin/products" className="font-medium underline underline-offset-4">
            All products
          </Link>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error.error}
        </p>
      )}

      <ProductForm
        product={product}
        collections={collections}
        uploads={uploads}
        pending={pending}
        error={error}
        onSubmit={(formData) => startTransition(() => dispatch(formData))}
        headerActions={<DeleteProductButton product={product} disabled={pending} />}
      />
    </div>
  );
}

/** Empties the add-product form (asks first, since it can't be undone). */
function ClearFormButton({ onClear, disabled }: { onClear: () => void; disabled: boolean }) {
  const [confirming, setConfirming] = useState(false);

  return confirming ? (
    <div className="flex items-center gap-2 rounded-full border border-stone-300 bg-background py-1 pr-1 pl-3 text-[13px]">
      <span>Clear everything?</span>
      <button
        type="button"
        onClick={onClear}
        className="rounded-full bg-font px-3 py-1 font-medium text-white transition hover:bg-font-muted"
      >
        Clear
      </button>
      <button type="button" onClick={() => setConfirming(false)} className="rounded-full px-2 py-1 text-stone-600 hover:text-font">
        Cancel
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={() => setConfirming(true)}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-full border border-stone-300 bg-background px-4 py-2 text-[13px] font-medium text-primary shadow-sm transition hover:bg-stone-100 disabled:opacity-60"
    >
      <Eraser className="size-4" /> Clear all
    </button>
  );
}

function DeleteProductButton({ product, disabled }: { product: Product; disabled: boolean }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, startDelete] = useTransition();

  function remove() {
    setError(null);
    startDelete(async () => {
      try {
        const result = await deleteProductAction(product.id);
        if (isActionError(result)) {
          setError(result.error);
          setConfirming(false);
        } else {
          router.push("/admin/products");
        }
      } catch {
        setError("The product couldn't be deleted. Please try again.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      {confirming ? (
        <div className="flex items-center gap-2 rounded-full border border-red-200 bg-red-50 py-1 pr-1 pl-3 text-[13px]">
          <span className="text-red-800">Delete permanently?</span>
          <button
            type="button"
            onClick={remove}
            disabled={deleting}
            className="flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {deleting && <Loader2 className="size-3.5 animate-spin" />}
            Delete
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={deleting}
            className="rounded-full px-2 py-1 text-stone-600 hover:text-font"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={disabled}
          className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60"
        >
          <Trash size={16} /> Delete
        </button>
      )}
      {error && (
        <p role="alert" className="max-w-xs text-right text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

/* ─────────────────────────────── Form ─────────────────────────────── */

function ProductForm({
  product,
  collections,
  uploads,
  pending,
  error,
  onSubmit,
  headerActions,
}: {
  /** Present when editing: pre-fills the form and switches it to "edit" mode. */
  product?: Product;
  collections: Collection[] | null;
  /** Deletes photos uploaded here that are removed before being saved. */
  uploads: UploadTracker;
  pending: boolean;
  error: { error: string; path?: string } | null;
  onSubmit: (formData: FormData) => void;
  /** Extra controls next to the save button (e.g. clear, delete). */
  headerActions?: ReactNode;
}) {
  const editing = !!product;
  const initialRows = product ? toOptionRows(product) : [emptyRow(0)];
  const nextKey = useRef(initialRows.length);
  const [title, setTitle] = useState(product?.title ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  // Drafts can be saved without a price (stored as 0 → shown blank).
  const [price, setPrice] = useState(product?.price ? String(product.price) : "");
  const [category, setCategory] = useState<string>(product?.category ?? "");
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? "draft");
  const [options, setOptions] = useState<OptionRow[]>(initialRows);
  // Gallery photos, keyed so tiles keep their identity when one is removed or made the cover.
  // While a photo uploads, `url` is "" and `preview` holds a local blob URL.
  const nextImageKey = useRef(product?.images.length ?? 0);
  const [images, setImages] = useState<GalleryImage[]>(
    () => product?.images.map((url, key) => ({ key, url })) ?? [],
  );
  const [galleryErrors, setGalleryErrors] = useState<string[]>([]);
  // Number of images still uploading; saving waits for them.
  const [uploading, setUploading] = useState(0);
  const busy = pending || uploading > 0;

  const fieldError = (path: string) => (error?.path === path ? error.error : undefined);

  // Uploads that finish after this form was cleared are deleted instead of kept.
  const [uploadGeneration] = useState(uploads.generation);
  const uploaded = (url: string) => uploads.add(url, uploadGeneration);
  /** An image upload replaced or removed `oldUrl` (`newUrl` is "" when removed). */
  function swapped(oldUrl: string, newUrl: string) {
    if (newUrl) uploaded(newUrl);
    if (oldUrl !== newUrl) uploads.release(oldUrl);
  }

  // Rows without an uploaded image are ignored; blank option prices are omitted (= use the product price).
  const variantsJson = JSON.stringify(
    options
      .filter((o) => o.mediaUrl.trim())
      .map((o) => ({
        ...(o.variantId && { id: o.variantId }),
        mediaUrl: o.mediaUrl.trim(),
        label: o.label.trim(),
        ...(o.price.trim() && { price: o.price.trim() }),
      })),
  );

  function updateOption(key: number, patch: Partial<OptionRow>) {
    setOptions((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }

  const imagesJson = JSON.stringify(images.filter((i) => i.url).map((i) => i.url));
  const trackUpload = (active: boolean) => setUploading((n) => n + (active ? 1 : -1));

  /** Adds several photos at once: previews appear immediately, uploads run a few at a time. */
  function addGalleryFiles(files: File[]) {
    const errors: string[] = [];
    const room = MAX_GALLERY_IMAGES - images.length;
    if (files.length > room) {
      errors.push(`Only ${MAX_GALLERY_IMAGES} photos are allowed, so ${files.length - room} ${files.length - room === 1 ? "was" : "were"} skipped.`);
    }

    const queued: { key: number; file: File }[] = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      const invalid = validateImageFile(file);
      if (invalid) errors.push(`${file.name}: ${invalid}`);
      else queued.push({ key: nextImageKey.current++, file });
    }
    setGalleryErrors(errors);
    if (!queued.length) return;

    const previews = new Map(queued.map(({ key, file }) => [key, URL.createObjectURL(file)]));
    setImages((list) => [...list, ...queued.map(({ key }) => ({ key, url: "", preview: previews.get(key) }))]);
    setUploading((n) => n + queued.length);

    const uploadOne = async ({ key, file }: { key: number; file: File }) => {
      try {
        const url = await uploadImage(file, "products");
        uploaded(url);
        setImages((list) => list.map((i) => (i.key === key ? { key, url } : i)));
      } catch (e) {
        setImages((list) => list.filter((i) => i.key !== key));
        setGalleryErrors((list) => [...list, `${file.name}: ${e instanceof Error ? e.message : "The upload failed."}`]);
      } finally {
        URL.revokeObjectURL(previews.get(key)!);
        setUploading((n) => n - 1);
      }
    };

    // A small pool keeps big batches from flooding the connection.
    const queue = [...queued];
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) await uploadOne(next);
    };
    for (let i = 0; i < Math.min(UPLOAD_CONCURRENCY, queued.length); i++) void worker();
  }

  // Same order the store uses: cover image, else the first option's photo.
  const previewImage = images.find((i) => i.url)?.url ?? options.find((o) => o.mediaUrl)?.mediaUrl;
  const previewPrice = Number(price.replace(/,/g, ""));

  return (
    <form id={FORM_ID} onSubmit={handleSubmit} noValidate>
      {product && <input type="hidden" name="id" value={product.id} />}

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-title text-3xl">{editing ? "Edit product" : "Add product"}</h1>
          <p className="mt-1 truncate text-sm text-stone-500">
            {editing ? product.title : "Create a listing for the storefront."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {headerActions}
          <button
            type="submit"
            disabled={busy}
            className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-[13px] font-medium text-font-light shadow-lg transition hover:bg-primary/85 disabled:opacity-60"
          >
            {pending && <Loader2 className="size-4 animate-spin" />}
            {uploading > 0
              ? "Uploading…"
              : pending
                ? "Saving…"
                : editing
                  ? "Save changes"
                  : status === "draft"
                    ? "Save draft"
                    : "Save product"}
          </button>
        </div>
      </div>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {/* ───── Main column ───── */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card title="Product details">
            <TextField
              label="Title"
              placeholder="e.g. HP EliteBook 1040 G6"
              id="title"
              name="title"
              value={title}
              action={setTitle}
              error={fieldError("title")}
              extraProps={{ maxLength: 150, autoComplete: "off" }}
            />
            <Textarea
              label="Description"
              id="description"
              name="description"
              value={description}
              placeholder="Key specs and what's in the box, e.g. 16GB RAM, 512GB SSD, Intel Core i7…"
              onChange={setDescription}
            />
            {fieldError("description") && <p className="-mt-3 text-xs text-red-600">{fieldError("description")}</p>}
          </Card>

          <Card
            title="Gallery"
            description={`Photos of the product from every angle, up to ${MAX_GALLERY_IMAGES}. The first one is the cover shown on the product card. Shoppers see these together with the option photos below. JPG, PNG, WebP or AVIF, up to 5 MB each.`}
          >
            {fieldError("images") && (
              <p className="-mt-1 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{fieldError("images")}</p>
            )}
            {galleryErrors.length > 0 && (
              <ul className="-mt-1 flex flex-col gap-0.5 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {galleryErrors.map((message, i) => (
                  <li key={i}>{message}</li>
                ))}
              </ul>
            )}

            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
              {images.map((image, index) => (
                <li key={image.key} className="flex flex-col gap-1">
                  <div className="relative">
                    {image.url ? (
                      <ImageUpload
                        folder="products"
                        value={image.url}
                        removeLabel="Remove photo"
                        onChange={(url) => {
                          swapped(image.url, url);
                          setImages((list) =>
                            url ? list.map((i) => (i.key === image.key ? { ...i, url } : i)) : list.filter((i) => i.key !== image.key),
                          );
                        }}
                        onUploadingChange={trackUpload}
                      />
                    ) : (
                      <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={image.preview} alt="" className="size-full object-cover opacity-50" />
                        <Loader2 className="absolute inset-0 m-auto size-5 animate-spin text-font" aria-label="Uploading" />
                      </div>
                    )}
                    {index === 0 && (
                      <span className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-font-light">
                        Cover
                      </span>
                    )}
                  </div>
                  {index > 0 && image.url && (
                    <button
                      type="button"
                      onClick={() => setImages((list) => [image, ...list.filter((i) => i.key !== image.key)])}
                      className="self-start text-[11px] text-stone-500 hover:text-font hover:underline"
                    >
                      Make cover
                    </button>
                  )}
                </li>
              ))}

              {images.length < MAX_GALLERY_IMAGES && (
                // Always-empty tile: each upload adds a new image to the end of the list.
                <li key="new">
                  <ImageDropTile
                    onFiles={addGalleryFiles}
                    label={images.length === 0 ? "Add photos" : "Add more"}
                    hint={`Select several · ${MAX_GALLERY_IMAGES - images.length} left`}
                  />
                </li>
              )}
            </ul>

            <input type="hidden" name="images" value={imagesJson} />
          </Card>

          <Card
            title="Options"
            description="Each option is a version shoppers can pick, like a colour or storage size, with one photo of its own. Leave the price blank to use the product price."
          >
            {fieldError("variants") && (
              <p className="-mt-1 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{fieldError("variants")}</p>
            )}

            <ul className="flex flex-col gap-3">
              {options.map((option, index) => {
                return (
                  <li key={option.key} className="flex gap-3 rounded-xl border border-stone-200 p-3">
                    <ImageUpload
                      className="w-24 shrink-0"
                      folder="products"
                      label="Option photo"
                      value={option.mediaUrl}
                      onChange={(url) => {
                        swapped(option.mediaUrl, url);
                        updateOption(option.key, { mediaUrl: url });
                      }}
                      onUploadingChange={trackUpload}
                    />

                    <div className="grid min-w-0 flex-1 content-start gap-3 sm:grid-cols-2">
                      <TextField
                        label={index === 0 ? "Option name" : undefined}
                        id={`option-${option.key}-label`}
                        name={`option-label-${option.key}`}
                        placeholder={options.length > 1 ? "e.g. 256GB · Midnight" : "Optional"}
                        value={option.label}
                        action={(v) => updateOption(option.key, { label: v })}
                        extraProps={{ maxLength: 60, autoComplete: "off" }}
                      />
                      <TextField
                        label={index === 0 ? "Price override" : undefined}
                        id={`option-${option.key}-price`}
                        name={`option-price-${option.key}`}
                        placeholder="Same as product"
                        prefix={CURRENCY_SYMBOL}
                        value={option.price}
                        action={(v) => updateOption(option.key, { price: v })}
                        extraProps={{ inputMode: "decimal", autoComplete: "off" }}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        uploads.release(option.mediaUrl);
                        setOptions((rows) => rows.filter((r) => r.key !== option.key));
                      }}
                      disabled={options.length === 1}
                      aria-label={`Remove option ${index + 1}`}
                      className="self-start rounded-full p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:invisible"
                    >
                      <Trash size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>

            {options.length < MAX_OPTIONS && (
              <button
                type="button"
                onClick={() =>
                  setOptions((rows) => [...rows, emptyRow(nextKey.current++)])
                }
                className="flex items-center gap-2 self-start rounded-full border border-dashed border-stone-300 px-4 py-2 text-[13px] font-medium text-stone-600 transition hover:border-primary hover:text-primary"
              >
                <AddCircle size={18} /> Add another option
              </button>
            )}

            <input type="hidden" name="variants" value={variantsJson} />
          </Card>

          <Card title="Pricing & stock">
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Price"
                placeholder="180,000"
                id="price"
                name="price"
                prefix={CURRENCY_SYMBOL}
                value={price}
                action={setPrice}
                hint={
                  previewPrice > 0
                    ? `Shoppers see ${formatPrice(customerPrice(previewPrice))} (your price + half of the 7.5% VAT, rounded to the nearest ₦50).`
                    : "Shoppers see this price + half of the 7.5% VAT, rounded to the nearest ₦50. Option prices work the same way."
                }
                error={fieldError("price")}
                extraProps={{ inputMode: "decimal", autoComplete: "off" }}
              />
              <TextField
                label="Inventory"
                placeholder="20"
                id="inventory"
                name="inventory"
                hint="Units in stock. At 0 the product shows as sold out."
                error={fieldError("inventory")}
                extraProps={{ inputMode: "numeric", autoComplete: "off", defaultValue: product?.inventory }}
              />
            </div>
          </Card>
        </div>

        {/* ───── Side column ───── */}
        <div className="flex flex-col gap-5 lg:sticky lg:top-4">
          <Card title="Visibility">
            <Dropdown
              options={statusOptions}
              label="Status"
              placeholder="Choose product status"
              defaultValue={product?.status ?? "draft"}
              name="status"
              id="status"
              onChange={(v) => setStatus(v as ProductStatus)}
              error={fieldError("status")}
            />
            <p className="-mt-2 text-xs text-stone-500">{STATUS_HINTS[status]}</p>
          </Card>

          <Card title="Organization">
            <Dropdown
              options={categoryOptions}
              label="Category"
              placeholder="Choose a product category"
              defaultValue={product?.category ?? undefined}
              name="category"
              id="category"
              onChange={(v) => setCategory(String(v))}
              error={fieldError("category")}
            />
            <Dropdown
              options={collections?.map((c) => ({ label: c.label, value: c.slug })) ?? []}
              label="Collections"
              placeholder="Add collections"
              defaultValue={product?.collections.map((c) => c.slug)}
              multiple
              name="collections"
              id="collections"
              error={fieldError("collections")}
            />
          </Card>

          <Card title="Preview" description="How the product card will look in the store.">
            <div className="overflow-hidden rounded-xl border border-stone-200">
              <div className="grid aspect-4/5 place-content-center bg-stone-50 text-stone-300">
                {previewImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={previewImage} alt="" className="size-full object-cover" />
                ) : (
                  <Gallery size={36} />
                )}
              </div>
              <div className="flex flex-col gap-1 p-3">
                <p className="text-[11px] tracking-wider text-stone-500 uppercase">
                  {categoryOptions.find((c) => c.value === category)?.label ?? "Category"}
                </p>
                <p className={cn("line-clamp-1 text-sm font-medium", !title && "text-stone-400")}>
                  {title || "Product title"}
                </p>
                <p className={cn("text-sm font-semibold", !(previewPrice > 0) && "text-stone-400")}>
                  {/* The storefront price (admin price + half VAT). */}
                  {formatPrice(previewPrice > 0 ? customerPrice(previewPrice) : 0)}
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </form>
  );
}

function Card({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-stone-200 bg-background p-5 shadow-sm">
      <div>
        <h2 className="font-title text-lg">{title}</h2>
        {description && <p className="mt-1 text-sm text-stone-500">{description}</p>}
      </div>
      {children}
    </section>
  );
}
