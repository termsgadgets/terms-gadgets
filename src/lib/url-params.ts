/** Search-param helpers shared by admin Server Components and client tables. */

export type UrlParams = Record<string, string | undefined>;

/** Builds `?a=1&b=2` from the current params with a patch applied (empty values are dropped). */
export function buildQuery(current: UrlParams, patch: UrlParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...patch })) {
    if (value) params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

type RawParam = string | string[] | undefined;

const first = (value: RawParam) => (Array.isArray(value) ? value[0] : value);

/** A 1-based `page` param; anything invalid becomes 1. */
export function parsePage(value: RawParam) {
  const n = Number(first(value));
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** A param restricted to known values; anything else becomes undefined. */
export function parseEnum<T extends string>(value: RawParam, allowed: readonly T[]): T | undefined {
  const v = first(value);
  return allowed.includes(v as T) ? (v as T) : undefined;
}

/** A free-text param, trimmed and length-capped. */
export function parseText(value: RawParam, max = 100) {
  return first(value)?.trim().slice(0, max) || undefined;
}
