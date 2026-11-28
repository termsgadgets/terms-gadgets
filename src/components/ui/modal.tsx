"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "center" | "right" | "left" | "top";

const variants: Record<Variant, string> = {
  center:
    "m-auto w-[min(94vw,30rem)] max-h-[90dvh] rounded-2xl starting:open:translate-y-4 starting:open:scale-95",
  right:
    "my-0 ml-auto mr-0 h-dvh max-h-dvh w-full max-w-md starting:open:translate-x-full",
  left: "my-0 ml-0 mr-auto h-dvh max-h-dvh w-full max-w-sm starting:open:-translate-x-full",
  top: "mx-auto mt-0 mb-auto w-full max-w-2xl rounded-b-2xl sm:mt-16 sm:rounded-2xl starting:open:-translate-y-6",
};

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Visually hide the title (it is still announced to screen readers). */
  hideTitle?: boolean;
  variant?: Variant;
  className?: string;
  children: ReactNode;
};

/**
 * Accessible modal built on the native <dialog> element: focus trapping,
 * Esc-to-close and the top layer come for free from the browser.
 */
export function Modal({
  open,
  onClose,
  title,
  hideTitle,
  variant = "center",
  className,
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // showModal() focuses the first focusable element; prefer an explicit target.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      // Fires on Esc and on programmatic close. Only report it while this modal
      // is meant to be open, so switching modal A → B doesn't close B.
      onClose={() => open && onClose()}
      // Clicking the backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={cn(
        "overflow-hidden bg-background p-0 text-font shadow-2xl",
        "opacity-100 transition-[opacity,translate,scale] duration-300 ease-out starting:open:opacity-0",
        "backdrop:bg-primary/50 backdrop:backdrop-blur-[2px]",
        variants[variant],
        className,
      )}
    >
      {open && (
        <div className="flex h-full max-h-[inherit] flex-col">
          <header
            className={cn(
              "flex items-center justify-between gap-4 border-b border-font-light px-6 py-4",
              hideTitle && "sr-only",
            )}
          >
            <h2 className="font-title text-lg">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="-mr-2 rounded-full p-2 text-font transition hover:bg-font-light/60"
              aria-label="Close"
            >
              <X className="size-5" />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </div>
      )}
    </dialog>
  );
}
