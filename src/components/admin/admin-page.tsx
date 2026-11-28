"use client";

import { greeting } from "@/lib/utils";
import { SafeUser } from "@/lib/types";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Suggestion = {
  label: string;
  image: string;
  description: string;
  route: string;
  button: {
    content: string;
    route: string;
  };
};

const suggestions: Suggestion[] = [
  {
    label: "Add products to inventory",
    image: "/img/add-a-new-product.jpg",
    description: "Showcase your products so shoppers know what they can buy",
    route: "/admin/products",
    button: {
      content: "Add a new product",
      route: "/admin/products/new",
    },
  },
  {
    label: "Setup a product collection",
    image: "/img/add-a-new-product-collection.jpg",
    description:
      "Organize your products into groups so shoppers can find what they need faster.",
    route: "/admin/collections",
    button: {
      content: "Add a new collection",
      route: "/admin/collections/new",
    },
  },
  {
    label: "View customers' orders",
    image: "/img/view-customer-orders.jpg",
    description:
      "Stay on top of incoming sales and keep your deliveries moving smoothly.",
    route: "/admin/orders",
    button: {
      content: "Track an order",
      route: "/admin/orders",
    },
  },
];

export default function AdminPageUI(props: { user: SafeUser | null }) {
  const router = useRouter();

  const username = props.user?.name || "Terms";
  const [greetingMsg] = useState(greeting() || "Welcome");

  // useEffect(() => {
  //   setGreetingMsg(greeting());
  // }, []);

  return (
    <div className="pt-28">
      <div className="max-w-150 mx-auto flex flex-col items-center">
        <p className="font-medium text-stone-500 mb-2">
          {greetingMsg}, {username}
        </p>
        <h1 className="font-title text-5xl text-center font-bold leading-tight">
          What would you like to do today?
        </h1>
      </div>

      <div className="max-w-5xl w-full mx-auto flex flex-wrap justify-center gap-4 mt-12">
        {suggestions.map((suggestion) => (
          <div
            key={suggestion.label}
            role="button"
            tabIndex={0}
            className="w-[27%] min-h-70 flex flex-col p-2 pb-4 border border-stone-300 rounded-lg shadow-2xl cursor-pointer hover:-translate-y-1 transition-all duration-300"
            onClick={() => router.push(suggestion.route)}
          >
            <Image
              src={suggestion.image}
              alt={suggestion.label}
              width={300}
              height={300}
              className="w-full h-36 object-cover rounded-lg"
            />
            <div className="px-2 mt-2 flex-1">
              <h2 className="font-medium mb-0.5">{suggestion.label}</h2>
              <p className="text-sm text-stone-500">{suggestion.description}</p>
            </div>

            <div className="px-2 shrink-0 mt-7">
              <Link
                href={suggestion.button.route}
                onClick={(e) => {
                  const target = e.target as HTMLAnchorElement;
                  e.stopPropagation();
                  e.preventDefault();
                  router.push(target.href);
                }}
                className="text-xs font-medium border border-stone-300 px-2.5 py-1.5 rounded-full shadow-lg"
              >
                {suggestion.button.content}
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
