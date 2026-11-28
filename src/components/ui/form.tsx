import type { ButtonHTMLAttributes, InputHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
};

export function Field({ label, hint, className, id, ...props }: FieldProps) {
  const inputId = id ?? props.name;
  return (
    <label htmlFor={inputId} className={cn("block", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      <input
        id={inputId}
        className="w-full rounded-lg border border-font-light bg-background px-3.5 py-2.5 text-sm outline-none transition placeholder:text-font-muted focus:border-primary focus:ring-2 focus:ring-primary/10 user-invalid:border-red-500"
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-font-light-muted">{hint}</span>}
    </label>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  loading?: boolean;
};

export function Button({
  variant = "primary",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-60",
        variant === "primary" && "bg-primary text-white hover:bg-primary/85",
        variant === "secondary" && "bg-secondary text-white hover:bg-secondary/90",
        variant === "outline" && "border border-primary text-font hover:bg-primary hover:text-white",
        variant === "ghost" && "text-font hover:bg-font-light/50",
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}
