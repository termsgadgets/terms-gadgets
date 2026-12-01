"use client";

import { useUI } from "./providers";

const CONTACT = "Contact support";

export function Footer() {
  const { open } = useUI();
  const columns = [
    { title: "Shop", links: ["New arrivals", "Best sellers", "Gift cards", "Sale"] },
    { title: "Help", links: ["Shipping", "Returns", "Size guide", CONTACT] },
    { title: "Company", links: ["Our story", "Sustainability", "Journal", "Careers"] },
  ];

  return (
    <footer id="footer" className="mt-auto bg-dark-background text-font-light">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 md:grid-cols-[1.5fr_repeat(3,1fr)] lg:px-8">
        <div>
          <p className="font-title text-2xl text-white">Terms Gadgets</p>
          <p className="mt-4 max-w-xs text-sm text-font-light-muted">
            Join the list for early access to new collections and members-only offers.
          </p>
          <form className="mt-5 flex max-w-sm gap-2" onSubmit={(e) => {
              e.preventDefault(); // TODO: POST to your newsletter endpoint
              e.currentTarget.reset();
            }}>
            <input
              type="email"
              required
              placeholder="Email address"
              aria-label="Email address"
              className="min-w-0 flex-1 rounded-full border border-white/15 bg-transparent px-4 py-2.5 text-sm text-white outline-none placeholder:text-font-light-muted focus:border-white/50"
            />
            <button className="rounded-full bg-white px-5 text-sm font-medium text-font hover:bg-font-light">
              Join
            </button>
          </form>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="text-sm font-semibold text-white">{col.title}</p>
            <ul className="mt-4 space-y-2.5 text-sm text-font-light-muted">
              {col.links.map((l) => (
                <li key={l}>
                  {l === CONTACT ? (
                    // Opens Account → Support (customers sign in first if needed).
                    <button
                      type="button"
                      onClick={() => open("auth", { authView: "login", then: "auth", account: { section: "support" } })}
                      className="hover:text-white"
                    >
                      {l}
                    </button>
                  ) : (
                    <a href="#" className="hover:text-white">
                      {l}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-7xl px-4 py-6 text-xs text-font-light-muted sm:px-6 lg:px-8">
          © 2026 Terms Gadgets. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
