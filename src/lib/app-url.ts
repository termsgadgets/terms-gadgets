import "server-only";
import { headers } from "next/headers";

/**
 * Absolute base URL of the site, for links in emails.
 * Prefers APP_URL; otherwise falls back to the current request's Origin
 * (Server Action requests always carry it).
 */
export async function getAppUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, "");
  try {
    const origin = (await headers()).get("origin");
    if (origin) return origin;
  } catch {
    // Outside a request (e.g. a script).
  }
  return "http://localhost:3000";
}
