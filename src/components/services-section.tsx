"use client";

import { Clock, House, Store } from "lucide-react";
import Image from "next/image";
import { SERVICE_MODE_LABELS } from "@/lib/constants";
import type { Service, ServiceMode } from "@/lib/types";
import { formatServicePrice } from "@/lib/utils";
import { useUI } from "./providers";

const MODE_ICONS: Record<ServiceMode, typeof House> = { home: House, office: Store };

/** Storefront list of bookable services (set in Admin → Services). */
export function ServicesSection({ services }: { services: Service[] }) {
  const { user, open } = useUI();

  function book(service: Service) {
    // Bookings belong to an account (customers follow them under Account → Service bookings).
    if (user) open("booking", { service });
    else open("auth", { authView: "login", then: "booking", service });
  }

  return (
    <section id="services" className="scroll-mt-16 border-b border-font-light bg-font-light/15">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs tracking-[0.25em] text-font-light-muted uppercase">Services</p>
            <h2 className="mt-2 font-title text-3xl">Let us handle it for you</h2>
            <p className="mt-2 max-w-xl text-sm text-font-light-muted">
              Book a service at our office or have us come to you. Pick a date that suits you; we&apos;ll confirm and send
              the final price before you pay.
            </p>
          </div>
        </div>

        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => (
            <li key={service.id} className="flex flex-col overflow-hidden rounded-2xl border border-font-light bg-background">
              {service.mediaUrl && (
                <div className="relative aspect-[16/9] bg-font-light/40">
                  <Image
                    src={service.mediaUrl}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
              )}
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-title text-xl">{service.title}</h3>
                  <p className="shrink-0 pt-1 text-sm font-semibold tabular-nums">{formatServicePrice(service)}</p>
                </div>
                {service.duration && (
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-font-light-muted">
                    <Clock className="size-3.5" /> {service.duration}
                  </p>
                )}
                {service.description && (
                  <p className="mt-3 line-clamp-4 text-sm whitespace-pre-line text-font-light-muted">{service.description}</p>
                )}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {service.modes.map((mode) => {
                    const Icon = MODE_ICONS[mode];
                    return (
                      <span key={mode} className="flex items-center gap-1 rounded-full bg-font-light/50 px-2.5 py-1 text-[11px] font-medium">
                        <Icon className="size-3" /> {SERVICE_MODE_LABELS[mode]}
                      </span>
                    );
                  })}
                </div>
                <div className="mt-auto pt-5">
                  <button
                    type="button"
                    onClick={() => book(service)}
                    className="w-full rounded-full bg-primary py-2.5 text-sm font-medium text-white transition hover:bg-primary/85"
                  >
                    Book this service
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
