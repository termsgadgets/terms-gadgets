import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

/**
 * Lets phones and tablets on the same Wi-Fi open the dev server at
 * http://<this computer's LAN IP>:3000. Next.js blocks dev assets for any
 * hostname other than localhost, so this computer's private IPv4 addresses are
 * allowed (read at start-up, so it follows you between networks). Add other
 * hostnames, e.g. a tunnel, with DEV_ALLOWED_ORIGINS="a.example.com,*.b.example.com".
 * Development only; ignored by `next build`/`next start`.
 */
function devOrigins(): string[] {
  const isPrivate = (ip: string) =>
    /^10\./.test(ip) || /^192\.168\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);

  const lanIps = Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal && isPrivate(net.address))
    .map((net) => net!.address);

  const extra = (process.env.DEV_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return [...new Set([...lanIps, ...extra])];
}

type RemotePattern = { protocol: "https"; hostname: string; pathname?: string };

/**
 * Product images can only come from our own storage (uploads are checked
 * server-side too): Cloudinary in development, the R2 bucket in production.
 * Hosts are read from the same env vars the storage code uses.
 */
function imageHosts(): RemotePattern[] {
  const patterns: RemotePattern[] = [];

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (cloudName) patterns.push({ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudName}/**` });

  const r2PublicUrl = process.env.R2_PUBLIC_URL;
  if (r2PublicUrl) {
    try {
      patterns.push({ protocol: "https", hostname: new URL(r2PublicUrl).hostname });
    } catch {
      console.warn(`R2_PUBLIC_URL is not a valid URL: ${r2PublicUrl}`);
    }
  }

  return patterns;
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: devOrigins(),
  images: {
    remotePatterns: imageHosts(),
  },
  // Admin push-notification service worker: never cached, same-origin scripts only.
  async headers() {
    return [
      {
        source: "/admin.webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json; charset=utf-8" }],
      },
      {
        source: "/admin-sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
