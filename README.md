# Maison — single-page e-commerce UI

A single-page storefront built with **Next.js 16 (App Router)** and **Tailwind CSS v4**:

- Product grid with **infinite scrolling** (cursor pagination + `IntersectionObserver`)
- Filters by **category**, **collection** and **price range** (dual-handle slider + inputs), plus sorting
- **Search** two ways: an inline header field that filters the grid live, and a **search modal** (`⌘K` / `Ctrl+K`) with instant results and keyboard navigation
- **Modals** for auth (sign in / register / forgot password / account), cart (slide-over), checkout (3 steps + confirmation), product quick view, and mobile filters
- Fully responsive, keyboard accessible (native `<dialog>`), brand tokens in one place

The UI runs on **mock data**. Every network call is isolated in `src/lib/api.ts` so you can wire up your backend without touching components.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start   # production
npm run lint
```

Requires Node.js 20.9+ (built and tested on Node 22). `next/font` downloads the Google Fonts at build time, so the first build needs internet access.

---

## Steps I took

### 1. Checked the latest versions
Before scaffolding I queried npm for the current releases (`npm view <pkg> version`):

| Package | Version used |
|---|---|
| next / create-next-app | 16.4.6 |
| react / react-dom | 19.3.1 |
| tailwindcss / @tailwindcss/turbopack | 4.3.5 |
| lucide-react (icons) | 1.82.0 |
| eslint | 10.15.0 |
| eslint-config-next | 16.4.6 |
| typescript | 6.0.3 (see note) |
| @types/node | 26.x |
| @types/react / @types/react-dom | 19.3.x |

### 2. Scaffolded the project
```bash
npx create-next-app@latest shop --ts --tailwind --eslint --app --src-dir \
  --import-alias "@/*" --use-npm --turbopack --yes
```
This generated a Next 16 project with Cache Components and Partial Prefetching enabled in `next.config.ts`, and Tailwind v4 wired through Turbopack's CSS loader (`@tailwindcss/turbopack`) instead of a PostCSS config.

### 3. Upgraded everything to latest
`create-next-app` pinned some older majors (ESLint 9, which npm flags as deprecated, TypeScript 5, `@types/node` 20), so I upgraded all dependencies with `npm i <pkg>@latest`.

**TypeScript note:** TypeScript 7.0 (the new native compiler) is out, but `typescript-eslint`, which `eslint-config-next` depends on, doesn't support it yet (its peer range is `>=4.8.4 <6.1.0`) and `npm run lint` crashes with it. So I pinned **TypeScript 6.0.3**, the newest version the lint toolchain supports. Once typescript-eslint adds TS 7 support, upgrade with `npm i -D typescript@latest`.

### 4. Read the current docs
Next.js 16 ships its documentation inside the package (`node_modules/next/dist/docs/`), and the generated `AGENTS.md` tells you to read it because APIs have changed. I read the guides on fonts, CSS/Tailwind, images, caching / Cache Components and `use-search-params` before writing code. Things that changed what I wrote:
- **`next/image`**: `priority` is deprecated → I used the new `preload` prop. Remote images need `images.remotePatterns`.
- **Cache Components**: uncached async data must sit behind `<Suspense>` (or use `"use cache"`), and `Math.random()`/`Date.now()` need special handling during prerender, so the mock catalogue uses a **seeded** PRNG.
- **Root layout** uses Next 16's global `LayoutProps<"/">` type helper.
- **React 19.2+**: I used `useEffectEvent` (stable) for observer/keyboard callbacks, `useActionState` for the auth forms, `<Context value>` instead of `<Context.Provider>`, and `use(Context)`.

### 5. Set up the brand theme and fonts
- Pasted your `@theme` colour tokens into `src/app/globals.css`. Tailwind v4 turns each into utilities (`bg-primary`, `text-secondary`, `text-font-muted`, `bg-dark-background`, …).
- Loaded **Libre Baskerville** and **DM Sans** with `next/font/google` (self-hosted, no layout shift), exposed as CSS variables, and mapped them in an `@theme inline` block to `font-title` and `font-dms`.
- One small change: your `--font-title` fallback was `sans-serif`, but Libre Baskerville is a serif, so I used `serif` as the fallback.

### 6. Defined data types and an API layer
- `src/lib/types.ts`: `Product`, `Category`, `Collection`, `ProductFilters`, `ProductPage` (cursor-paginated), `CartItem`, `User`.
- `src/lib/api.ts`: the **only** file that "talks to the backend": `getProducts`, `searchProducts`, `getFilterOptions`, `login`, `register`, `requestPasswordReset`, `logout`, `placeOrder`. Each currently returns mock data with a short artificial delay so you can see the loading states.
- `src/lib/mock-data.ts`: 150 generated products across 7 categories and 5 collections, with placeholder photos from picsum.photos.

### 7. Built the state layer
- **Cart**: `src/lib/cart-store.ts` is a tiny external store read with `useSyncExternalStore` and persisted to `localStorage` (SSR-safe, no hydration mismatch, no extra dependency). Lines are keyed by product + size.
- **UI**: `src/components/providers.tsx` holds which modal is open, the auth view and the signed-in user.
- **Filters** live in the `Shop` component. Typing and slider dragging are debounced (300 ms); checkbox and chip clicks apply instantly.

### 8. Built the page
- `Header`: announcement bar, sticky header, nav anchors, inline search with clear button and `⌘K` hint, account and cart buttons (cart badge).
- `Hero`: dark section using `dark-background`, plus a "Browse by collection" list that applies collection filters.
- `FilterPanel`: category checkboxes, collection chips, dual-handle price slider with min/max inputs, "Clear all". Shown as a sticky sidebar on desktop and a left drawer modal on mobile.
- Toolbar: result count, sort select, removable active-filter pills.
- `ProductGrid` + `ProductCard`: skeleton loading, infinite scroll (loads the next page 600px before the end), New/Sale badges, ratings, hover "Add to cart" and quick-view actions, empty state, error state with retry, and an end-of-list message.
- `Footer`: newsletter field and link columns.

### 9. Built the modals
All modals share one component, `src/components/ui/modal.tsx`, built on the native **`<dialog>`** element, so focus trapping, `Esc` to close and top-layer stacking come from the browser. It supports center, left/right drawer and top-sheet variants, closes on backdrop click, locks page scroll (`html:has(dialog[open])`) and animates in with Tailwind's `starting:` variant.

- **Auth**: sign in, create account, forgot password (with a confirmation screen), and an account view with sign out once logged in. Show/hide password, built-in validation.
- **Cart**: slide-over with quantity controls, remove, free-shipping progress bar, subtotal, checkout button.
- **Checkout**: Information → Delivery → Payment stepper with editable review rows, order summary sidebar (discount field, shipping, tax, total), and a confirmation screen that clears the cart.
- **Search**: instant results, popular searches, ↑/↓/Enter keyboard navigation, "See all results" applies the query to the grid.
- **Quick view**: image, details, size picker, quantity, add to cart.

### 10. Verified
- `tsc --noEmit` and `npm run lint` pass with no warnings.
- `npm run build` succeeds and `/` prerenders as static.
- Drove the UI in headless Chrome at desktop and mobile sizes: infinite scroll (12 → 60 cards while scrolling), category filter, search modal → quick view → add to cart → checkout through all three steps → confirmation (cart cleared), sign in, `Esc` closing modals. No runtime errors.
- Fixed two issues found this way: the search input didn't get focus when its modal opened (the dialog focused the close button first, so the modal now focuses any `[data-autofocus]` element), and the mobile filter drawer showed "Filters" twice.

---

## Project structure

```
src/
├─ app/
│  ├─ globals.css           # brand tokens (@theme), fonts, base styles
│  ├─ layout.tsx            # fonts + providers
│  └─ page.tsx              # loads filter options, renders <Shop/>
├─ components/
│  ├─ shop.tsx              # page composition + filter state
│  ├─ header.tsx  hero.tsx  footer.tsx
│  ├─ filter-panel.tsx      # categories, collections, price range
│  ├─ product-grid.tsx      # infinite scroll grid
│  ├─ product-card.tsx
│  ├─ providers.tsx         # modal / auth UI context
│  ├─ modals/               # auth, cart, checkout, search, quick-view
│  └─ ui/                   # modal (dialog), form field, button
├─ hooks/
│  ├─ use-infinite-products.ts
│  └─ use-debounced-value.ts
└─ lib/
   ├─ api.ts                # ← BACKEND INTEGRATION POINT
   ├─ cart-store.ts         # cart state + localStorage
   ├─ constants.ts          # price bounds, shipping methods, thresholds
   ├─ mock-data.ts          # delete after integrating
   ├─ types.ts
   └─ utils.ts
```

---

## Integrating your backend

1. **Products**: in `getProducts(filters, cursor)`, call your endpoint and return `{ items, nextCursor, total }`. Pass `nextCursor: null` on the last page. If your API uses page numbers, put the page number in `cursor` as a string.
2. **Filter options**: `getFilterOptions()` returns your categories and collections. It runs on the server in `page.tsx`; add `"use cache"` to it (Cache Components is on) or leave it uncached to stream.
3. **Search**: `searchProducts(query)` powers the modal's quick results.
4. **Auth**: replace `login` / `register` / `requestPasswordReset` / `logout`. To restore a session on load, initialise `user` in `providers.tsx` from your session (cookie/token).
5. **Cart**: works client-side out of the box. If your backend owns the cart, call your API inside `commit()` in `cart-store.ts`.
6. **Checkout**: `placeOrder()` receives items, shipping details and method. The card fields are **UI placeholders only**: swap them for your payment provider's hosted fields/SDK and send its token in `paymentToken`. The form never keeps or sends the card inputs.
7. **Images**: add your CDN host to `images.remotePatterns` in `next.config.ts`, then remove `picsum.photos`.
8. **Constants**: price bounds, shipping methods, free-shipping threshold and the placeholder tax rate (`checkout-modal.tsx`) are in `src/lib/constants.ts`. Ideally move tax and shipping to your backend.
9. Delete `src/lib/mock-data.ts`.

## Changing the brand

Edit the `@theme` block in `src/app/globals.css`; every component uses those tokens. To change fonts, swap the `next/font/google` imports in `layout.tsx` and keep the same CSS variable names.
