"use client";

import { cn } from "@/lib/utils";
import { AddCircle } from "iconsax-reactjs";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  options: {
    label: string;
    value: string;
  }[];
  placeholder?: string;
  label: string;
  multiple?: boolean;
  /** Initial selection: a value, or an array of values when `multiple`. */
  defaultValue?: string | string[];
  name: string;
  id: string;
  /** Called with the new value (string, or string[] when `multiple`). */
  onChange?: (value: string | string[]) => void;
  error?: string;
};

function DropdownLabel(props: {
  multiple: boolean;
  label: string;
  value: Props["options"] | string | string[];
  removeValue?: (val: string) => void;
  openDropdown?: () => void;
}) {
  if (!props.multiple) {
    return (
      <span
        className={cn(
          "w-full flex items-center justify-between",
          !props.value ? "text-stone-400" : "text-primary",
        )}
      >
        <span className="text-sm">{props.label}</span>
        <ChevronsUpDown size={18} className="text-primary" />
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-1">
      {props.value.length === 0 && (
        <span className="text-xs px-1.5 py-1 rounded-full bg-font-muted/40 flex items-center gap-1">
          <AddCircle variant="Bold" size={14} className="shrink-0" />
          {props.label}
        </span>
      )}
      {props.value.length > 0 &&
        (props.value as Props["options"]).map((val) => (
          <span
            key={val.value}
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              props.removeValue?.(val.value);
            }}
            className="text-xs px-1.5 py-1 rounded-full bg-font-muted/40 flex items-center gap-0.5"
          >
            {val.label}
            <X size={14} className="shrink-0" />
          </span>
        ))}

      {props.value.length > 0 && (
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            props.openDropdown?.();
          }}
        >
          <AddCircle variant="Bold" size={20} className="shrink-0" />
        </span>
      )}
    </span>
  );
}

export default function Dropdown({
  placeholder = "Select an option",
  multiple = false,
  ...props
}: Props) {
  const [value, setValue] = useState<string[] | string>(() => {
    const initial = props.defaultValue;
    if (multiple) return Array.isArray(initial) ? initial : initial ? [initial] : [];
    return (Array.isArray(initial) ? initial[0] : initial) ?? "";
  });
  const [isOpen, setIsOpen] = useState(false);

  // Computed from the current value (not inside a state updater) so the
  // parent's onChange runs in the event handler, not during render.
  function updateValue(next: (prev: string[] | string) => string[] | string) {
    const updated = next(value);
    setValue(updated);
    props.onChange?.(updated);
  }

  const dropdownContainerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [isCloseToBottom, setCloseToBottom] = useState(false);
  useEffect(() => {
    const element = dropdownRef.current;
    if (!element) return;

    let animationFrameId: number;

    const checkPosition = () => {
      const rect = element.getBoundingClientRect();
      const viewportHeight =
        window.innerHeight || document.documentElement.clientHeight;

      const isBeyondBottom = rect.bottom > viewportHeight;

      const isWithin40px = viewportHeight - rect.bottom <= 40;

      if (isBeyondBottom || isWithin40px) {
        setCloseToBottom(true);

        return;
      } else {
        setCloseToBottom(false);
      }

      animationFrameId = requestAnimationFrame(checkPosition);
    };

    animationFrameId = requestAnimationFrame(checkPosition);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [isOpen]);

  useEffect(() => {
    // Only listen for outside clicks when the dropdown is actually open
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const dropdownContainer = dropdownContainerRef.current;

      // .contains() returns true if target is the container itself OR a child inside it
      if (dropdownContainer && !dropdownContainer.contains(target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    // Cleanup function removes the listener on unmount or before re-running
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const label = props.options.find((o) => o.value === value)?.label;

  const displayedValue = !multiple
    ? value
    : ((value as string[])
        .map((v) => props.options.find((o) => o.value === v))
        .filter(Boolean) as Props["options"]);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={props.id} className="text-sm font-medium">{props.label}</label>
      <div ref={dropdownContainerRef} className="relative">
        <button
          type="button"
          id={props.id}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => setIsOpen((prev) => !prev)}
          className={cn(
            "w-full flex items-center justify-between border min-h-11 rounded-xl px-3 py-1.5 text-sm shadow",
            isOpen ? "outline-2 outline-secondary" : props.error ? "border-red-400" : "border-stone-200",
          )}
        >
          <DropdownLabel
            label={label || placeholder}
            value={displayedValue}
            multiple={multiple}
            removeValue={(val) =>
              multiple &&
              updateValue((prev) => (prev as string[]).filter((p) => p !== val))
            }
          />
        </button>

        {isOpen && (
          <div
            ref={dropdownRef}
            className={cn(
              "w-full absolute z-10 bg-background border border-stone-200 rounded-xl flex flex-col p-2",
              isCloseToBottom
                ? "bottom-[calc(100%+10px)]"
                : "top-[calc(100%+10px)]",
            )}
          >
            {props.options.map((option) => {
              const selected = multiple
                ? value.includes(option.value)
                : value === option.value;

              return (
                <button
                  type="button"
                  key={option.value}
                  onClick={() => {
                    if (multiple) {
                      updateValue((prev) => {
                        const current = prev as string[];
                        if (current.includes(option.value))
                          return current.filter((c) => c !== option.value);
                        return [...current, option.value];
                      });
                    } else {
                      updateValue(() => option.value);
                    }
                    setIsOpen(false);
                  }}
                  className={cn(
                    "text-left hover:bg-stone-100 px-3 rounded-lg py-2 text-sm",
                    selected
                      ? "text-font flex items-center justify-between"
                      : "text-stone-500 hover:text-stone-700",
                  )}
                >
                  {option.label} {selected && <Check size={16} />}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Submitted values: one hidden input per selection (none when empty). */}
      {(Array.isArray(value) ? value : value ? [value] : []).map((v) => (
        <input key={v} type="hidden" name={props.name} value={v} />
      ))}
      {props.error && <p className="text-xs text-red-600">{props.error}</p>}
    </div>
  );
}
