"use client";

import { logoutAction } from "@/app/actions/auth";
import { matchesLink, sidebarlinks } from "@/lib/data";
import { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Logout } from "iconsax-reactjs";
import { NotificationBell, useAdminNotifications, type AdminNotifications } from "./notification-bell";
import { Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { redirect, usePathname } from "next/navigation";
import { ReactNode, useActionState } from "react";

type Props = {
  children: ReactNode;
  user: User | null;
};

function ProfileSection(props: { username: string; notifications: AdminNotifications }) {
  const [, formAction, isPending] = useActionState(logoutAction, null);

  return (
    <div className="flex items-center lg:justify-between gap-x-4 lg:gap-x-0">
      <div className="flex items-center gap-2">
        <span className="w-6 h-5 bg-secondary text-font-light font-semibold text-xs rounded grid place-content-center">
          {props.username.slice(0, 3)}
        </span>
        <p className="text-font-light text-xs">{props.username}</p>
      </div>

      <div className="flex items-center">
        <NotificationBell state={props.notifications} align="right" className="lg:hidden mr-3" />

        <form action={formAction}>
          <button
            type="submit"
            disabled={isPending}
            className="flex text-left relative text-font-light-muted hover:text-font-light mr-3 items-center gap-x-1"
          >
            <Logout size={20} />
            <span className="text-xs hidden lg:inline">Logout</span>
          </button>
        </form>
      </div>
    </div>
  );
}

function SearchBar() {
  return (
    <div className="w-full lg:pr-3">
      <div
        role="button"
        tabIndex={0}
        className="w-full h-9 rounded-xl lg:mb-5  bg-background/30 hover:bg-background/50 text-font-light/70 font-medium flex items-center gap-2 px-3"
      >
        <Search size={16} />
        <span className="text-sm">Search...</span>
      </div>
    </div>
  );
}

export default function AdminShell(props: Props) {
  const pathname = usePathname();
  const username = props.user?.name || "Terms";

  const isAuthPage = pathname === "/admin/sign-in";
  // Customers can sign in on the storefront too, so being signed in isn't enough.
  const isAdmin = props.user?.role === "admin";
  const notifications = useAdminNotifications(isAdmin && !isAuthPage);

  if (!isAdmin && !isAuthPage) {
    return redirect("/admin/sign-in");
  }

  if (isAdmin && isAuthPage) {
    return redirect("/admin");
  }

  if (!isAdmin && isAuthPage) {
    return (
      <div className="w-full h-screen flex items-center justify-center">
        {props.children}
      </div>
    );
  }

  return (
    <div className="w-full lg:h-screen bg-dark-background p-1 lg:flex">
      <aside className="lg:w-75 py-4 px-4 lg:px-0 lg:pl-3 flex flex-col">
        <div className="mb-10 lg:mb-5 lg:pr-3 flex items-center justify-between">
          <Image
            src="/logo.jpeg"
            alt="Terms Gadget admin"
            width={30}
            height={30}
            className="w-8 h-8 rounded-full"
          />

          <NotificationBell state={notifications} align="left" className="hidden lg:block mr-3" />

          <div className="w-1/2 md:w-1/3 lg:hidden">
            <SearchBar />
          </div>

          <div className="lg:hidden">
            <ProfileSection username={username} notifications={notifications} />
          </div>
        </div>

        <div className="hidden lg:block">
          <SearchBar />
        </div>

        <div className="no-scrollbar flex-1 flex lg:flex-col justify-start md:justify-center lg:justify-start gap-1 lg:pr-1 overflow-auto">
          {sidebarlinks.map((link) => {
            const active = matchesLink(link, pathname);

            return (
              <Link
                key={link.label.toLowerCase()}
                href={link.route}
                className={cn(
                  "text-sm font-semibold rounded-xl px-2.5 py-2.5 flex items-center gap-x-2",
                  active
                    ? "bg-background/30 text-font-light"
                    : "hover:bg-background/8 text-font-light-muted",
                )}
              >
                <link.icon size={20} />
                {link.label}
              </Link>
            );
          })}
        </div>

        <div className="hidden lg:block">
          <ProfileSection username={username} notifications={notifications} />
        </div>
      </aside>

      <main className="w-full rounded-lg bg-background h-[calc(100vh-8px)] overflow-auto p-4">
        {props.children}
      </main>
    </div>
  );
}
