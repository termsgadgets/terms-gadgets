"use client";

import { cn } from "@/lib/utils";
import type { HTMLInputTypeAttribute, InputHTMLAttributes, ReactNode } from "react";

type Props = {
  label?: string;
  type?: HTMLInputTypeAttribute;
  name: string;
  id: string;
  placeholder?: string;
  className?: string;
  /** Controlled value. Omit to leave the input uncontrolled. */
  value?: string | number | readonly string[];
  /** Called with the new value on every change. */
  action?: (value: string) => void;
  /** Shown inside the field on the left, e.g. a currency symbol. */
  prefix?: ReactNode;
  hint?: string;
  error?: string;
  extraProps?: InputHTMLAttributes<HTMLInputElement>;
};

export default function TextField(props: Props) {
  const describedBy = props.error ? `${props.id}-error` : props.hint ? `${props.id}-hint` : undefined;

  return (
    <div className="w-full flex flex-col gap-2">
      {props.label && (
        <label htmlFor={props.id} className="text-sm font-medium">{props.label}</label>
      )}
      <div className="relative">
        {props.prefix && (
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-stone-400">
            {props.prefix}
          </span>
        )}
        <input
          {...props.extraProps}
          type={props.type || "text"}
          name={props.name}
          id={props.id}
          {...(props.value !== undefined && { value: props.value })}
          onChange={(e) => {
            props.extraProps?.onChange?.(e);
            props.action?.(e.target.value);
          }}
          aria-invalid={props.error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "w-full border border-stone-200 h-11 rounded-xl px-3 py-1.5 text-sm shadow placeholder:text-stone-400 outline-secondary",
            props.prefix ? "pl-8" : undefined,
            props.error ? "border-red-400" : undefined,
            props.className,
          )}
          placeholder={props.placeholder}
        />
      </div>
      {props.error ? (
        <p id={`${props.id}-error`} className="text-xs text-red-600">{props.error}</p>
      ) : props.hint ? (
        <p id={`${props.id}-hint`} className="text-xs text-stone-500">{props.hint}</p>
      ) : null}
    </div>
  );
}
