import type { Metadata } from "next";
import { DM_Sans, Libre_Baskerville } from "next/font/google";
import { Suspense } from "react";
import { Providers, SessionSync } from "@/components/providers";
import { getUser } from "@/lib/user";
import "./globals.css";

const libreBaskerville = Libre_Baskerville({
  variable: "--font-libre-baskerville",
  subsets: ["latin"],
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Terms Gadgets",
  description:
    "Shop phones, laptops, desktops and accessories online at Terms Gadgets — compare options, check out securely and get your gadgets delivered to your door.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${libreBaskerville.variable} ${dmSans.variable} h-full`}
    >
      <body className="flex min-h-full flex-col">
        <Providers>
          {children}
          {/* Reads the session cookie, so it streams in behind its own boundary. */}
          <Suspense fallback={null}>
            <SessionLoader />
          </Suspense>
        </Providers>
      </body>
    </html>
  );
}

async function SessionLoader() {
  const user = await getUser();
  return <SessionSync user={user} />;
}
