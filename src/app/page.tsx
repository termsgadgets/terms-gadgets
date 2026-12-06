import { Suspense } from "react";
import { Shop } from "@/components/shop";
import { getStoreFilterOptions } from "@/lib/product";
import { getActiveServices } from "@/lib/service";
import { getStoreSettings } from "@/lib/settings";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <ShopLoader />
    </Suspense>
  );
}

/**
 * Loads the filter options on the server, then hands off to the client-side
 * shop. With Cache Components on, wrap your real fetch in "use cache" (or
 * leave it uncached and it will stream in behind the Suspense boundary).
 */
async function ShopLoader() {
  const [{ categories, collections, priceRange }, settings, services] = await Promise.all([
    getStoreFilterOptions(),
    getStoreSettings(),
    getActiveServices(),
  ]);
  return (
    <Shop categories={categories} collections={collections} priceRange={priceRange} settings={settings} services={services} />
  );
}
