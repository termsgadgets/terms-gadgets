"use client";

import { getLinkInfo } from "@/lib/data";
import { ChevronLeft } from "lucide-react";
import { redirect, usePathname, useRouter } from "next/navigation";
import { ReactNode } from "react";

type Props = {
  children: ReactNode;
  showAddButton?: boolean;
  addButtonText?: string;
  addButtonRoute?: string;
};

export default function AdminPageShell({
  showAddButton = true,
  ...props
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const linkInfo = getLinkInfo(pathname);

  if (!linkInfo) {
    return redirect("/");
  }

  const isMainPage = linkInfo.route === pathname;

  const buttonText =
    props.addButtonText ||
    `Add ${linkInfo.label.slice(0, linkInfo.label.length - 1)}`;

  return (
    <div>
      <div className="w-full flex items-center justify-between">
        <div className="flex items-center gap-4">
          {!isMainPage && (
            <button
              type="button"
              onClick={() => router.back()}
              className="w-7 h-7 border border-stone-200 rounded-full grid place-content-center shadow-lg"
            >
              <ChevronLeft size={18} />
            </button>
          )}
          <div className="flex items-center gap-x-2">
            <linkInfo.icon size={20} />
            <p className="text-sm font-medium">{linkInfo.label}</p>
          </div>
        </div>
        {showAddButton && (
          <button
            type="button"
            onClick={() =>
              props.addButtonRoute && router.push(props.addButtonRoute)
            }
            className="bg-primary text-font-light text-[13px] font-medium px-4 py-1.5 rounded-full drop-shadow-2xl"
          >
            {buttonText}
          </button>
        )}
      </div>

      <div className="w-full">{props.children}</div>
    </div>
  );
}
