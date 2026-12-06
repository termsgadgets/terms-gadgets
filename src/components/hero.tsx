import { ArrowDown } from "lucide-react";
import type { FilterOption } from "@/lib/types";

/** The hero only lists the first few collections; the product filters still show them all. */
const MAX_HERO_COLLECTIONS = 5;

type Props = {
  collections: FilterOption[];
  activeCollections: string[];
  onToggleCollection: (id: string) => void;
};

export function Hero({ collections, activeCollections, onToggleCollection }: Props) {
  return (
    <section id="top" className="bg-dark-background text-font-light">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.3fr_1fr] lg:items-end lg:px-8">
        <div>
          <p className="text-xs tracking-[0.25em] text-font-light-muted uppercase">New arrivals every week</p>
          <h1 className="mt-5 font-title text-4xl leading-[1.1] text-white sm:text-5xl lg:text-6xl">
            The latest tech.
            <br />
            Prices that <em className="text-secondary">make sense.</em>
          </h1>
          <p className="mt-6 max-w-md text-font-light-muted">
            Phones, laptops, desktops and accessories — compare options, find the right fit
            for how you work and play, and get it delivered to your door.
          </p>
          <a
            href="#shop"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-font transition hover:bg-font-light"
          >
            Shop all gadgets <ArrowDown className="size-4" />
          </a>
        </div>

        <div id="collections" className="scroll-mt-24">
          <p className="mb-4 text-xs tracking-[0.25em] text-font-light-muted uppercase">
            Browse by collection
          </p>
          <ul className="divide-y divide-white/10 border-y border-white/10">
            {collections.slice(0, MAX_HERO_COLLECTIONS).map((c, i) => {
              const active = activeCollections.includes(c.id);
              return (
                <li key={c.id}>
                  <a
                    href="#shop"
                    onClick={() => !active && onToggleCollection(c.id)}
                    className="group flex items-center justify-between py-3.5 transition"
                  >
                    <span className="flex items-baseline gap-4">
                      <span className="text-xs text-font-light-muted tabular-nums">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`font-title text-lg transition group-hover:translate-x-1 ${active ? "text-secondary" : "text-white"}`}
                      >
                        {c.name}
                      </span>
                    </span>
                    <span className="text-font-light-muted transition group-hover:text-white">→</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
