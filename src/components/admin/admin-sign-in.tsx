"use client";

import { loginAdminAction } from "@/app/actions/auth";
import { InputField } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useActionState } from "react";

const formFields: InputField[] = [
  {
    type: "email",
    name: "email",
    label: "Email address",
    id: "email",
    placeholder: "e.g. admin@termsgadgets.com",
  },
  {
    type: "password",
    name: "password",
    label: "Password",
    id: "password",
    placeholder: "••••••••",
  },
];

export default function AdminSignInPage() {
  const [state, formAction, isPending] = useActionState(loginAdminAction, null);

  return (
    <div className="max-w-100 w-full px-4">
      <h1 className="font-title text-2xl font-semibold">Welcome, Admin</h1>
      <p className="text-sm text-stone-500">Sign in to access admin panel.</p>

      <form action={formAction} className="mt-7 w-full space-y-3">
        {formFields.map((field) => (
          <label
            key={field.id}
            htmlFor={field.id}
            className="min-w-50 flex flex-col border border-stone-300 px-3 py-1.5 rounded-lg"
          >
            {field.label && <span className="text-xs">{field.label}</span>}
            <input
              key={field.id}
              type={field.type || "text"}
              id={field.id}
              name={field.name}
              placeholder={field.placeholder}
              className={cn(
                "text-sm mt-1 outline-none",
                field.type === "password" && "placeholder:text-3xl",
              )}
            />
          </label>
        ))}
        {state && "error" in state && <p>{state.error}</p>}
        <button
          type="submit"
          disabled={isPending}
          className="w-full bg-primary text-font-light h-13 text-sm rounded-lg"
        >
          {isPending ? "Signing in..." : "Sign in"}
        </button>
      </form>
    </div>
  );
}
