import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, ChevronLeft, CreditCard, LifeBuoy, ShoppingBag, Truck, Wrench } from "lucide-react";
import { Footer } from "@/components/footer";
import { AuthModal } from "@/components/modals/auth-modal";
import { ShopLocationDetails } from "@/components/payment-details";
import { BUSINESS_INFO } from "@/lib/constants";
import { getActiveServices } from "@/lib/service";
import { getStoreSettings } from "@/lib/settings";
import { formatServicePrice } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About us · Terms Gadgets",
  description:
    "Terms Gadgets is a registered gadget store and service centre in Benin City, Edo State: phones, laptops, desktops and accessories, plus repairs and customization.",
};

/** CAC's public company search, where anyone can look the business up. */
const CAC_SEARCH_URL = "https://icrp.cac.gov.ng/public-search";

export default function AboutPage() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-font-light/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpeg" alt="Terms Gadgets home" className="size-12 rounded-full" />
          </Link>
          <Link href="/" className="flex items-center gap-1 text-sm hover:text-secondary">
            <ChevronLeft className="size-4" /> Back to shop
          </Link>
        </div>
      </header>

      <main id="top" className="flex-1">
        <section className="bg-dark-background text-font-light">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24 lg:px-8">
            <p className="text-xs tracking-[0.25em] text-font-light-muted uppercase">About us</p>
            <h1 className="mt-5 max-w-3xl font-title text-4xl leading-[1.1] text-white sm:text-5xl">
              Gadgets you can trust, from people <em className="text-secondary">you can reach.</em>
            </h1>
            <p className="mt-6 max-w-2xl text-font-light-muted">
              Terms Gadgets is a gadget store and service centre based in Benin City, Edo State. We sell phones, laptops,
              desktops and accessories, and when your device needs care, we repair and customize it too.
            </p>
          </div>
        </section>

        <Suspense fallback={<div className="min-h-96" />}>
          <AboutContent />
        </Suspense>
      </main>

      <Footer />
      <AuthModal />
    </>
  );
}

async function AboutContent() {
  const [settings, services] = await Promise.all([getStoreSettings(), getActiveServices()]);

  const offers = [
    {
      icon: ShoppingBag,
      title: "Gadgets",
      description: "Phones, laptops, desktops and accessories for work, study and play, with clear prices.",
      href: "/#shop",
      cta: "Shop gadgets",
    },
    ...services.map((s) => ({
      icon: Wrench,
      title: s.title,
      description: s.description.split("\n")[0] || formatServicePrice(s),
      href: "/#services",
      cta: `Book · ${formatServicePrice(s)}`,
    })),
  ];

  const reasons = [
    {
      icon: BadgeCheck,
      title: "A registered business",
      description: `We're ${BUSINESS_INFO.registeredName}, registered with the Corporate Affairs Commission. Our details are below.`,
    },
    {
      icon: CreditCard,
      title: "Simple, clear payment",
      description: "Pay by bank transfer to our business account, using your order or booking ID as the reference.",
    },
    {
      icon: Truck,
      title: settings.pickup ? "Delivered or collected" : "Delivered to you",
      description: settings.pickup
        ? "Have your order delivered to your door, or pick it up from our store for free."
        : "Choose standard or express delivery at checkout.",
    },
    {
      icon: LifeBuoy,
      title: "Real support",
      description: "Questions about an order or a booking? Message us from your account and a member of our team will reply.",
    },
  ];

  return (
    <>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="font-title text-3xl">What we do</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offers.map(({ icon: Icon, title, description, href, cta }) => (
            <li key={title} className="flex flex-col rounded-2xl border border-font-light p-6">
              <Icon className="size-6 text-secondary" aria-hidden />
              <h3 className="mt-4 font-title text-xl">{title}</h3>
              <p className="mt-2 flex-1 text-sm text-font-light-muted">{description}</p>
              <Link href={href} className="mt-5 text-sm font-medium text-secondary hover:underline">
                {cta} →
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-y border-font-light bg-font-light/15">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <h2 className="font-title text-3xl">Why shop with us</h2>
          <ul className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {reasons.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <Icon className="size-6 text-secondary" aria-hidden />
                <h3 className="mt-3 font-medium">{title}</h3>
                <p className="mt-1.5 text-sm text-font-light-muted">{description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-x-12 gap-y-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <h2 className="font-title text-3xl">Business information</h2>
          <p className="mt-2 text-sm text-font-light-muted">Our registration details, as held by the Corporate Affairs Commission.</p>
          <dl className="mt-6 divide-y divide-font-light rounded-2xl border border-font-light text-sm">
            <InfoRow label="Registered name" value={BUSINESS_INFO.registeredName} />
            {BUSINESS_INFO.registrationNumber && <InfoRow label="Registration number" value={BUSINESS_INFO.registrationNumber} />}
            <InfoRow label="Registered office" value={BUSINESS_INFO.registeredAddress} />
          </dl>
          <p className="mt-4 flex items-start gap-2 text-sm">
            <BadgeCheck className="mt-0.5 size-4 shrink-0 text-secondary" aria-hidden />
            <span>
              {BUSINESS_INFO.registeredWith}. You can look us up on the{" "}
              <a href={CAC_SEARCH_URL} target="_blank" rel="noopener noreferrer" className="text-secondary hover:underline">
                CAC public search
              </a>
              .
            </span>
          </p>
        </div>

        {settings.pickup && (
          // Stacked on phones: a divider and space separate it from the business details above.
          <div className="border-t border-font-light pt-12 lg:border-t-0 lg:pt-0">
            <h2 className="font-title text-3xl">Visit or call us</h2>
            <p className="mt-2 text-sm text-font-light-muted">Drop by the store, or reach us by phone or email.</p>
            <ShopLocationDetails location={settings.pickup} title="Our store" className="mt-6 rounded-2xl p-5" />
          </div>
        )}
      </section>
    </>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-4 sm:flex-row sm:gap-6">
      <dt className="text-font-light-muted sm:w-44 sm:shrink-0">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
