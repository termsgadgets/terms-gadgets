"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { addDays, formatBookingDate } from "@/lib/booking-dates";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

const monthTitle = new Intl.DateTimeFormat("en-NG", { timeZone: "UTC", month: "long", year: "numeric" });

/** "2026-12" → the "YYYY-MM-DD" days of that month. */
function daysOfMonth(month: string) {
  const first = `${month}-01`;
  const days: string[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  return days;
}

/** Monday = 0 … Sunday = 6. */
const weekdayIndex = (date: string) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;

const shiftMonth = (month: string, by: number) => {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + by);
  return d.toISOString().slice(0, 7);
};

type Props = {
  /** Highlighted days ("YYYY-MM-DD"). */
  selected: readonly string[];
  onSelect: (date: string) => void;
  /** First and last days that can be shown or picked. */
  min: string;
  max: string;
  /** Why a day in range can't be picked, or null. Shown as the day's tooltip. */
  disabledReason?: (date: string) => string | null;
  /** Days drawn crossed out (e.g. blocked days), still clickable unless disabled. */
  struck?: readonly string[];
  /** Today, to outline it. */
  today?: string;
  className?: string;
};

/**
 * A small month calendar working on "YYYY-MM-DD" strings (no time zones).
 * Days before `min` or after `max`, and days with a `disabledReason`, can't be picked.
 */
export function Calendar({ selected, onSelect, min, max, disabledReason, struck = [], today, className }: Props) {
  const [month, setMonth] = useState(() => (selected[0] && selected[0] >= min ? selected[0] : min).slice(0, 7));
  const days = daysOfMonth(month);
  const canPrev = month > min.slice(0, 7);
  const canNext = month < max.slice(0, 7);

  return (
    <div className={cn("w-full max-w-sm select-none", className)}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          disabled={!canPrev}
          aria-label="Previous month"
          className="grid size-8 place-content-center rounded-full transition hover:bg-stone-100 disabled:opacity-30"
        >
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-sm font-medium" aria-live="polite">
          {monthTitle.format(new Date(`${month}-01T00:00:00Z`))}
        </p>
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, 1))}
          disabled={!canNext}
          aria-label="Next month"
          className="grid size-8 place-content-center rounded-full transition hover:bg-stone-100 disabled:opacity-30"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-stone-400" aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d} className="py-1">
            {d}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: weekdayIndex(days[0]) }, (_, i) => (
          <span key={`pad-${i}`} />
        ))}
        {days.map((date) => {
          const outOfRange = date < min || date > max;
          const reason = outOfRange ? "Not available" : (disabledReason?.(date) ?? null);
          const isSelected = selected.includes(date);
          const isStruck = struck.includes(date);
          return (
            <button
              key={date}
              type="button"
              disabled={!!reason}
              onClick={() => onSelect(date)}
              aria-pressed={isSelected}
              aria-label={`${formatBookingDate(date)}${reason ? ` (${reason})` : ""}${isStruck ? " (blocked)" : ""}`}
              title={reason ?? undefined}
              className={cn(
                "aspect-square rounded-lg text-sm tabular-nums transition",
                isSelected
                  ? isStruck
                    ? "bg-red-600 font-semibold text-white line-through"
                    : "bg-primary font-semibold text-white"
                  : reason
                    ? "cursor-not-allowed text-stone-300 line-through"
                    : "hover:bg-stone-100",
                !isSelected && isStruck && !reason && "text-red-600 line-through",
                !isSelected && date === today && "ring-1 ring-stone-300",
              )}
            >
              {Number(date.slice(8))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
