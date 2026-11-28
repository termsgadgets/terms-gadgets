import type { NextConfig } from "next";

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
