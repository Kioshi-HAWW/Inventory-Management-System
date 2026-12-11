# Icon Builders (VoltDesk) Electrical Contractor Inventory ERP — Technical Audit & Interview-Preparation Guide

> **Audit Scope:** Full-stack codebase, PostgreSQL schema (`supabase/migrations/0001`–`0007`), authentication & Row Level Security (RLS), Vercel & Supabase production infrastructure, and git history (`1e9b1e3` through `eb5abb5`).  
> **Production Deployment:** `https://icon-builders-erp.vercel.app` (Vercel project `icon-builders-erp`, region `bom1` / Mumbai)  
> **Active Database:** Supabase project `inventory-india` (`ikxmitcfglonnhgqwwqy`, AWS `ap-south-1` / Mumbai)  
> **Previous Database (Decommissioned):** Supabase project `Icon Builder Project` (`tqmxvbfmwsrbwnbjsigk`, AWS `ap-northeast-1` / Tokyo, status `INACTIVE`)  
> **Strict Grounding Policy:** Every file path, TypeScript symbol, npm package, API route, SQL object, query, environment variable name, and commit hash below is verified directly against the repository and provided production telemetry. Secret values from `.env.local` are never included. Unimplemented features and discrepancies in legacy documentation (`DEVELOPMENT_LOG.md`, `README.md`, `SETUP_CHECKLIST.md`) are explicitly called out.

---

## Table of Contents

1. [Section 1: Codebase & Infrastructure Inspection Findings](#section-1-codebase--infrastructure-inspection-findings)
2. [Section 2: System Architecture & Data Flow](#section-2-system-architecture--data-flow)
3. [Section 3: Technology Stack Deep Dive](#section-3-technology-stack-deep-dive)
4. [Section 4: Database Deep Dive](#section-4-database-deep-dive)
5. [Section 5: Authentication, Authorization & Security Architecture](#section-5-authentication-authorization--security-architecture)
6. [Section 6: Historical Issues, Production Debugging & Engineering Lessons](#section-6-historical-issues-production-debugging--engineering-lessons)

---

## Section 1: Codebase & Infrastructure Inspection Findings

### 1.1 Repository File & Folder Inventory

The repository root is `d:\Project\Inventory Dashboard\electrical-contractor-erp` (a single Next.js 15 App Router project with no monorepo workspaces).

| Directory / File | Type / Role | Verified Contents & Purpose |
| :--- | :--- | :--- |
| **`app/`** | Next.js App Router | Routes, layouts, global CSS, icons, and API Route Handlers |
| `app/layout.tsx` | Server Component (`RootLayout`) | Loads `app/globals.css`, sets metadata `"Icon Builders \| Electrical Contractor ERP"`, injects inline anti-flash `themeInitScript` in `<head>` |
| `app/globals.css` | Global Stylesheet | Custom CSS design system (CSS variables, `:root[data-theme="dark"]` tokens, layout, tables, modals, responsive drawer media queries) |
| `app/icon.svg` | Vector App Icon | Blue `#1D66F5` lightning-bolt SVG added in `02d9ee1` |
| `app/icon.png` | Raster App Icon | **Staged new file (uncommitted in git index)** (`git status --short`: `A  app/icon.png`) |
| `app/page.tsx` | Server Component (`Home`) | Immediately calls `redirect("/dashboard")` |
| `app/login/page.tsx` | Client Component (`LoginPage`, `LoginForm`) | Email/password Sign In, Sign Up, Forgot Password, Email Verification Pending (`verify-sent`) + Resend, and Google OAuth button wrapped in `<Suspense>` |
| `app/auth/callback/route.ts` | Route Handler (`GET`) | Exchanges PKCE `code` via `supabase.auth.exchangeCodeForSession(code)` with open-redirect guard (`safeNext`) |
| `app/auth/signout/route.ts` | Route Handler (`POST`) | Calls `supabase.auth.signOut()` and returns HTTP `302` redirect to `/login` |
| `app/auth/reset-password/page.tsx` | Client Component (`ResetPasswordPage`) | Calls `supabase.auth.updateUser({ password })` for authenticated recovery sessions |
| `app/dashboard/page.tsx` | Server Component (`DashboardPage`) | Auth + profile check, renders `<BusinessOnboarding />` if `business_id` is null, otherwise runs 3 parallel queries (`products`, `projects`, `invoices`) and renders `<DashboardShell />` |
| `app/dashboard/inventory/layout.tsx` | Server Component (`InventoryLayout`) | Wraps `/dashboard/inventory/*` in `<InventoryShell>` |
| `app/dashboard/inventory/page.tsx` | Server Component (`InventoryPage`) | Parallel fetch of active `products` (joined with `categories(name)`) + `categories`, computes `lowStockProducts` in-memory, renders `<ProductListClient />` |
| `app/dashboard/inventory/new/page.tsx` | Server Component (`NewProductPage`) | Fetches `categories`, renders `<ProductFormClient mode="create" />` |
| `app/dashboard/inventory/[id]/page.tsx` | Server Component (`ProductDetailPage`) | Parallel fetch of single product + `categories`; calls `notFound()` if missing; renders `<ProductDetailClient />` |
| `app/dashboard/inventory/categories/page.tsx` | Server Component (`CategoriesPage`) | Fetches `categories` and active `products` (`id, category_id`) for counts, renders `<CategoriesClient />` |
| `app/dashboard/inventory/suppliers/page.tsx` | Server Component (`SuppliersPage`) | Fetches `suppliers`, renders `<SuppliersClient />` |
| `app/dashboard/inventory/purchases/page.tsx` | Server Component (`PurchasesPage`) | Fetches up to 200 `purchases` joined with `suppliers(name)`, renders `<PurchasesClient />` |
| `app/dashboard/inventory/purchases/new/page.tsx` | Server Component (`NewPurchasePage`) | Parallel fetch of `suppliers` and active `products`, renders `<PurchaseFormClient />` |
| `app/dashboard/inventory/import/page.tsx` | Server Component (`SmartImportPage`) | Parallel fetch of active `products`, `suppliers`, `categories`, renders `<SmartImportClient />` |
| `app/dashboard/projects/layout.tsx` | Server Component (`ProjectsLayout`) | Wraps `/dashboard/projects/*` in `<InventoryShell>` |
| `app/dashboard/projects/page.tsx` | Server Component (`ProjectsPage`) | Parallel fetch of `projects` (joined with `customers(name,phone)`) and `customers`, renders `<ProjectsListClient />` |
| `app/dashboard/projects/[id]/page.tsx` | Server Component (`ProjectDetailPage`) | 5-way parallel fetch (`projects`, `customers`, `project_materials`, `stock_transactions`, active `products`); calls `notFound()` if missing; renders `<ProjectDetailClient />` |
| `app/dashboard/customers/layout.tsx` | Server Component (`CustomersLayout`) | Wraps `/dashboard/customers/*` in `<InventoryShell>` |
| `app/dashboard/customers/page.tsx` | Server Component (`CustomersPage`) | Fetches `customers`, renders `<CustomersClient />` |
| `app/api/inventory/import/extract/route.ts` | Route Handler (`POST`, Node.js) | Auth + role (`owner`/`manager`) guard, 15 MB image/PDF multipart parsing, `@google/genai` (`gemini-3.5-flash-lite`) structured JSON extraction, deterministic `handleHeuristicExtraction` fallback |
| `app/api/inventory/import/save/route.ts` | Route Handler (`POST`, Node.js) | Auth + role (`owner`/`manager`) guard, parallel category upsert, chunked (`CONCURRENCY_CHUNK_SIZE = 6`) RPC execution (`upsert_product`, `adjust_stock`, `purchase_stock`) |
| **`components/`** | UI Components | All `"use client"` except `InventoryShell.tsx` |
| `components/dashboard-shell.tsx` | Client Component (`DashboardShell`) | Overview shell, KPI cards, low-stock alerts, static chart placeholder, placeholder activity panel, responsive drawer |
| `components/business-onboarding.tsx` | Client Component (`BusinessOnboarding`) | First-time workspace creation calling `supabase.rpc("create_business", ...)` |
| `components/theme-toggle.tsx` | Client Component (`ThemeToggle`) | Toggles `document.documentElement.dataset.theme = "dark"` and `localStorage.theme` |
| `components/use-drawer.ts` | Client Hook (`useSidebarDrawer`) | Drawer `open` state, `Escape` key handler, `document.body.style.overflow = "hidden"` scroll lock, left-swipe touch close (`> 50px`) |
| `components/customers/CustomersClient.tsx` | Client Component (`CustomersClient`) | Search (`useDeferredValue`), customer table, create/edit modal via `upsert_customer` RPC |
| `components/projects/ProjectsListClient.tsx` | Client Component (`ProjectsListClient`) | Search, status filter, `PRJ-YY-NNN` generator, create modal via `upsert_project` RPC |
| `components/projects/ProjectDetailClient.tsx` | Client Component (`ProjectDetailClient`) | 3-tab detail view (Materials on Site, Movements Ledger, Details), status update, `issue_project_material` & `return_project_material` RPC modals |
| `components/inventory/InventoryShell.tsx` | Server Component (`InventoryShell`) | Auth + profile fetch gate wrapping `InventoryShellClient` |
| `components/inventory/InventoryShellClient.tsx` | Client Component (`InventoryShellClient`) | Shared sidebar/topbar/drawer shell for Inventory, Projects, and Customers |
| `components/inventory/ProductListClient.tsx` | Client Component (`ProductListClient`) | Search (`useDeferredValue`), category/stock filters, 50-row client pagination, Realtime `UPDATE` listener, `soft_delete_product` modal |
| `components/inventory/ProductFormClient.tsx` | Client Component (`ProductFormClient`) | Create/edit product form calling `upsert_product` RPC (with optional opening stock on create) |
| `components/inventory/ProductDetailClient.tsx` | Client Component (`ProductDetailClient`) | Product KPI cards, inline `adjust_stock` RPC panel, 3 tabs (`Edit Details`, `Stock Ledger`, `Price History`) |
| `components/inventory/PriceHistoryTable.tsx` | Client Component (`PriceHistoryTable`) | Client-side query on `price_history` ordered by `effective_at desc` |
| `components/inventory/StockLedger.tsx` | Client Component (`StockLedger`) | Paginated (`PAGE_SIZE = 20`) client-side query on `stock_transactions` with `{ count: "exact" }` |
| `components/inventory/StockBadge.tsx` | Client Component (`StockBadge`) | Renders red/amber/green badge based on `current === 0` / `current <= minimum` |
| `components/inventory/DeleteConfirmModal.tsx` | Client Component (`DeleteConfirmModal`) | Reusable confirmation dialog |
| `components/inventory/RealtimeLowStockBanner.tsx` | Client Component (`RealtimeLowStockBanner`) | Subscribes to `postgres_changes` (`event: "*"`) on `public.products` filtered by `business_id` |
| `components/inventory/CategoriesClient.tsx` | Client Component (`CategoriesClient`) | Category CRUD via `upsert_category` RPC and direct `.from('categories').delete()` |
| `components/inventory/SuppliersClient.tsx` | Client Component (`SuppliersClient`) | Supplier CRUD via `upsert_supplier` RPC and direct `.from('suppliers').delete()` |
| `components/inventory/PurchasesClient.tsx` | Client Component (`PurchasesClient`) | Purchase list + line-item modal querying `purchase_items` |
| `components/inventory/PurchaseFormClient.tsx` | Client Component (`PurchaseFormClient`) | Multi-line PO builder with live client WAC preview, submitting via `purchase_stock` RPC |
| `components/inventory/SmartImportClient.tsx` | Client Component (`SmartImportClient`) | 4-step wizard (`upload` → `mapping` → `preview` → `summary`), SheetJS CSV/XLSX parse, AI/OCR upload, duplicate check, CSV template download |
| **`lib/`** | Shared Helpers & Types | Supabase client factories, import logic, domain interfaces |
| `lib/supabase/client.ts` | Browser Supabase Factory | `createClient()` wrapping `@supabase/ssr` `createBrowserClient` |
| `lib/supabase/server.ts` | Server Supabase Factory | `createClient()` wrapping `@supabase/ssr` `createServerClient` + Next.js `cookies()` |
| `lib/inventory/column-detector.ts` | Import Column Utilities | `SYNONYMS` (internal), `detectColumnMapping`, `normalizeUnit`, `generateCsvTemplate` |
| `lib/inventory/duplicate-detector.ts` | Import Validation Engine | `detectDuplicates` (exact SKU, exact name, Jaccard token similarity `>= 0.7`), `validateRow`, `ExistingProductRef` |
| `lib/types/inventory.ts` | TypeScript Interfaces | `AppRole`, `StockTxnType`, `Category`, `Supplier`, `Product`, `PriceHistory`, `StockTransaction`, `Purchase`, `PurchaseItem`, `PurchaseLineInput`, `LowStockProduct` |
| `lib/types/projects.ts` | TypeScript Interfaces | `ProjectStatus`, `Customer`, `Project`, `ProjectMaterial` |
| `lib/types/import.ts` | TypeScript Interfaces | `ImportMode`, `ConfidenceLevel`, `DuplicateAction`, `DuplicateMatch`, `ExtractedProductRow`, `ColumnMapping`, `ImportResultSummary` |
| **`supabase/migrations/`** | SQL Migrations (`0001`–`0007`) | Complete PostgreSQL schema, triggers, RLS, RPCs, views, indexes, overload cleanup |
| **`scripts/`** | Node Verification Scripts | `scripts/test-endpoints.mjs` (dev server route smoke test) and `scripts/test-smart-import.mjs` (unit + endpoint tests) |
| **Root Configs & Docs** | Config & Reference | `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `middleware.ts`, `vercel.json`, `eslint.config.mjs`, `.env.example`, `.env.local` (untracked), `.gitignore` (modified in working tree), `.vercel/project.json`, `README.md`, `SETUP_CHECKLIST.md`, `DEVELOPMENT_LOG.md`, `USER_MANUAL.md`, `docs/manual-images/*.png` (12 PNGs) |

---

### 1.2 `package.json` Dependencies & Tooling Audit

| Package | Version | Classification | Actual Usage in Codebase |
| :--- | :--- | :--- | :--- |
| `next` | `^15.2.0` | Runtime | App Router, SSR Server Components, Route Handlers, Edge Middleware |
| `react` | `^19.0.0` | Runtime | UI rendering, `useState`, `useEffect`, `useMemo`, `useDeferredValue`, `Suspense` |
| `react-dom` | `^19.0.0` | Runtime | React DOM bindings |
| `@supabase/supabase-js` | `^2.49.1` | Runtime | PostgREST queries, RPC calls, Auth client, Realtime WebSocket channels |
| `@supabase/ssr` | `^0.6.1` | Runtime | `createBrowserClient` & `createServerClient` cookie-synchronized auth |
| `@google/genai` | `^3.4.0` | Runtime | Gemini API SDK (`gemini-3.5-flash-lite`) in `app/api/inventory/import/extract/route.ts` |
| `xlsx` | `^0.18.5` | Runtime | Client-side `.csv`, `.xlsx`, `.xls` parsing in `components/inventory/SmartImportClient.tsx` |
| `lucide-react` | `^0.468.0` | Runtime | UI iconography across shells, forms, tables, and auth views (`optimizePackageImports`) |
| `recharts` | `^2.15.1` | Runtime | **Installed but UNUSED.** Zero `import ... from "recharts"` statements exist anywhere in the repo; `DashboardShell` renders a static HTML/CSS bar chart placeholder (`.chart-placeholder` / `.chart-bars`). |
| `typescript` | `^5.7.3` | Dev | Strict TypeScript compiler (`"strict": true`, `"noEmit": true`) |
| `eslint` | `^9.19.0` | Dev | Flat config linting (`eslint.config.mjs`) |
| `eslint-config-next` | `^15.2.0` | Dev | `next/core-web-vitals` + `next/typescript` rules (`no-explicit-any: "warn"`, `no-unused-vars: "warn"`) |
| `@types/node` | `^22.13.4` | Dev | Node.js type definitions (e.g., `Buffer` in extract route) |
| `@types/react` | `^19.0.8` | Dev | React 19 type definitions |
| `@types/react-dom` | `^19.0.3` | Dev | React DOM 19 type definitions |

---

### 1.3 Next.js Rendering Strategy, Component Boundaries & Routing Findings

- **App Router & Dynamic SSR:** Every page under `app/dashboard/**` awaits `cookies()` inside `lib/supabase/server.ts` (`createClient()`), which automatically opts all dashboard routes into **dynamic per-request Server-Side Rendering (SSR)** rather than static pre-rendering.
- **Server Components vs. Client Components:**
  - All `page.tsx` and `layout.tsx` files inside `app/dashboard/**` (plus `app/layout.tsx`, `app/page.tsx`, and `components/inventory/InventoryShell.tsx`) are React Server Components. They authenticate via `supabase.auth.getUser()`, load `profiles` (`business_id`, `role`, `full_name`), execute initial read queries in parallel (`Promise.all(...)`), and pass serializable props down to `"use client"` interactive components.
  - All interactive screens (`LoginForm`, `ResetPasswordPage`, `DashboardShell`, `InventoryShellClient`, `BusinessOnboarding`, and every `*Client.tsx` component) use `"use client"`.
- **Zero Server Actions (`"use server"`):** There are **no `"use server"` directives** anywhere in the repository. Mutations happen via two mechanisms only:
  1. Direct browser-to-Supabase `supabase.rpc(...)` / `.delete()` calls using `@supabase/ssr`'s `createBrowserClient()`.
  2. `fetch()` requests to Next.js API Route Handlers (`POST /api/inventory/import/extract` and `POST /api/inventory/import/save`).
- **Missing Special App Router Boundary Files:** The repository has **no** `loading.tsx`, `error.tsx`, `global-error.tsx`, or custom `not-found.tsx` files. Only `notFound()` from `next/navigation` is called in `app/dashboard/inventory/[id]/page.tsx` and `app/dashboard/projects/[id]/page.tsx`, falling back to Next.js's built-in 404/error screens.

---

### 1.4 State Management, Form Validation, Error Handling & CRUD Workflows

#### State Management
There is **no global client store** (no Redux, Zustand, Jotai, or React Context providers). State is managed across four cleanly separated layers:
1. **Server-to-Client Hydration + `router.refresh()`:** Server Components fetch authoritative state and pass `initial*` props to Client Components. After mutations, Client Components update local state optimistically/imperatively and/or call `router.refresh()` to re-run the Server Component tree. Notably, `ProjectsListClient.tsx` and `ProjectDetailClient.tsx` include `useEffect(() => setProjects(initialProjects), [initialProjects])` (added in commit `c4bf77a`) because React `useState(initialProp)` ignores subsequent prop updates after `router.refresh()`.
2. **Local Component State & Non-Blocking Search:** `useState`, `useMemo`, and React 19 `useDeferredValue` (`ProductListClient.tsx`, `ProjectsListClient.tsx`, `CustomersClient.tsx`) keep typing responsive while filtering large lists.
3. **Browser Persistence & DOM State:** `ThemeToggle` (`components/theme-toggle.tsx`) and `themeInitScript` (`app/layout.tsx`) sync `localStorage.getItem('theme')` with `document.documentElement.dataset.theme = 'dark'`. `useSidebarDrawer` (`components/use-drawer.ts`) manages mobile/tablet drawer state and `document.body.style.overflow`.
4. **Live Server Push:** `ProductListClient.tsx` and `RealtimeLowStockBanner.tsx` subscribe to Supabase Realtime `postgres_changes` on `public.products` filtered by `business_id=eq.${businessId}`.

#### Form Validation & Error Handling
- **Auth Forms (`app/login/page.tsx`, `app/auth/reset-password/page.tsx`):** HTML5 `required` / `type="email"` / `minLength={6}` combined with explicit JavaScript checks (`!fullName.trim()`, `password.length < 6`, `password !== confirmPassword`) and error message mapping for `"invalid login credentials"` and `"email not confirmed"`.
- **Master Data & Transactional Forms:**
  - `ProductFormClient.tsx`, `CategoriesClient.tsx`, `SuppliersClient.tsx`, `CustomersClient.tsx`, `ProjectsListClient.tsx`, `ProjectDetailClient.tsx`, `PurchaseFormClient.tsx`: Validate non-empty names/codes, `qty > 0`, `unit_cost >= 0`, `qty <= current_stock` (issue), and `qty <= net` (return) before invoking PostgreSQL RPCs. RPC exceptions (`raise exception ...`) are caught via `if (rpcError) setError(rpcError.message)`.
  - `CategoriesClient.tsx` and `SuppliersClient.tsx` explicitly intercept PostgreSQL foreign-key violation code **`23503`** on direct `.delete()` calls to display human-readable dependency messages.
- **Smart Import Validation (`lib/inventory/duplicate-detector.ts`):** `validateRow()` separates blocking `errors` (empty name, negative quantity/prices/min stock) from non-blocking `warnings` (`selling_price < purchase_price`, intra-batch duplicate SKUs, and DB duplicate matches).
- **API Route Handlers:** Return structured HTTP `400`, `401`, `403`, and `500` JSON `{ error: string }`, while `/api/inventory/import/extract` gracefully falls back to `handleHeuristicExtraction()` if the Gemini key is absent or the upstream GenAI call throws.

#### Implemented CRUD & Transactional Workflows
| Domain | Create | Read | Update | Delete / Archive |
| :--- | :--- | :--- | :--- | :--- |
| **Business Onboarding** | `create_business` RPC (`BusinessOnboarding`) | `DashboardPage` / `InventoryShell` profile lookup | No UI (SQL RLS allows `owner` update on `businesses`) | No UI (`on delete restrict`) |
| **Products** | `upsert_product` RPC (with optional opening stock) | `InventoryPage` + `ProductDetailPage` + `StockLedger` + `PriceHistoryTable` | `upsert_product` RPC + `adjust_stock` RPC | `soft_delete_product` RPC (archives if history exists, hard-deletes + cascades `price_history` otherwise) |
| **Categories** | `upsert_category` RPC | `CategoriesPage` (with active product count) | `upsert_category` RPC | Direct `.from('categories').delete().eq('id', ...)` (owner RLS + FK check) |
| **Suppliers** | `upsert_supplier` RPC | `SuppliersPage` | `upsert_supplier` RPC | Direct `.from('suppliers').delete().eq('id', ...)` (owner RLS + FK check) |
| **Purchases** | `purchase_stock` RPC (multi-line, Moving WAC, discounts/tax/charges) | `PurchasesPage` + `PurchasesClient` modal (`purchase_items`) | Immutable after creation (no edit/delete UI) | Immutable |
| **Projects & Materials** | `upsert_project` RPC + `issue_project_material` RPC + `return_project_material` RPC | `ProjectsPage` + `ProjectDetailPage` (materials + `stock_transactions`) | `upsert_project` RPC (status & details) | No delete UI |
| **Customers** | `upsert_customer` RPC | `CustomersPage` | `upsert_customer` RPC | No delete UI |
| **Smart Import** | CSV/XLSX (`xlsx`) or Image/PDF (`/api/inventory/import/extract`) → `/api/inventory/import/save` | Preview table + `existingProducts` duplicate match | Inline cell edit in preview + `action: 'update'` | Row removal in preview UI |

---

### 1.5 Conditional Feature Verification Matrix

| Feature | Status | Verified Codebase Evidence |
| :--- | :--- | :--- |
| **PDF Generation / Export** | **NO** | No `jspdf`, `pdfkit`, `react-pdf`, `@react-pdf/renderer`, or `window.print()` exists anywhere. PDFs are **only accepted as upload inputs** for OCR extraction in `app/api/inventory/import/extract/route.ts` (`ALLOWED_MIME_TYPES` includes `'application/pdf'`). |
| **Excel / CSV Import** | **YES** | Client-side parsing of `.csv`, `.xlsx`, `.xls` via `xlsx` (`XLSX.read`, `XLSX.utils.sheet_to_json`) in `components/inventory/SmartImportClient.tsx`, paired with synonym auto-mapping in `lib/inventory/column-detector.ts`. |
| **Excel / CSV Export** | **PARTIAL (Template Only)** | There is **no** export of live inventory, purchases, or projects to Excel/CSV. `handleDownloadTemplate()` in `SmartImportClient.tsx` only downloads a static 6-row sample CSV (`generateCsvTemplate()` in `lib/inventory/column-detector.ts`) named `voltdesk_inventory_import_template.csv`. |
| **Google OAuth** | **YES (Code Complete; External Config Required)** | `handleGoogleAuth()` in `app/login/page.tsx` invokes `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "${window.location.origin}/auth/callback", queryParams: { access_type: "offline", prompt: "consent" } } })`, and `app/auth/callback/route.ts` exchanges the PKCE code. `SETUP_CHECKLIST.md` notes external Google Cloud & Supabase Dashboard Client ID/Secret setup is required per environment. |
| **AI / OCR / Gemini Integration** | **YES** | `@google/genai` (`GoogleGenAI`) in `app/api/inventory/import/extract/route.ts` calls `gemini-3.5-flash-lite` with `responseSchema` for structured JSON extraction of invoices/photos/PDFs, with `handleHeuristicExtraction` fallback when no key is set or the API call fails. |
| **Dark Mode** | **YES** | Anti-flash `themeInitScript` in `app/layout.tsx`, `ThemeToggle` in `components/theme-toggle.tsx` (used in `app/login/page.tsx`, `DashboardShell`, `InventoryShellClient`), and `:root[data-theme="dark"]` tokens in `app/globals.css`. |
| **Supabase Realtime** | **YES** | `ProductListClient.tsx` listens for `UPDATE` events on `public.products`; `RealtimeLowStockBanner.tsx` listens for `*` (`UPDATE` and `DELETE`) on `public.products` filtered by `business_id=eq.${businessId}`. |
| **Invoices, Reports, Settings, Search Bar, Notifications, Activity Feed** | **NO (Schema / UI Placeholders Only)** | `invoices`, `invoice_items`, `payments`, and `stock_reservations` tables exist in `0001_initial_schema.sql`, and `app/dashboard/page.tsx` queries `invoices` for KPI totals. However: (a) Sidebar `Invoices`, `Reports`, and `Settings` buttons in `DashboardShell` and `InventoryShellClient` trigger `alert("...next development milestone.")`; (b) `Help & support` only calls `drawer.close()`; (c) Topbar `.search-box input` and `.notification` bell have no `onChange`/`onClick` handlers; (d) `DashboardShell`'s `View all activity` button has no `onClick` handler and its bar chart is static CSS; (e) `recharts` is unused. |
| **`SUPABASE_SERVICE_ROLE_KEY`** | **NO** | Never referenced in `.env.example`, `.env.local`, `lib/`, `app/`, or `scripts/`. All server and API routes use `NEXT_PUBLIC_SUPABASE_ANON_KEY` with the caller's session cookies. |

---

### 1.6 Environment Variables, Scripts, Deployment Config & Legacy Docs Discrepancies

#### Environment Variables (Names Only — No Secret Values)
| Variable Name | Source / Where Referenced | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | `.env.example`, `.env.local`, `middleware.ts`, `lib/supabase/client.ts`, `lib/supabase/server.ts` | Public (Browser + Server) | Supabase project REST/Auth/Realtime URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.example`, `.env.local`, `middleware.ts`, `lib/supabase/client.ts`, `lib/supabase/server.ts` | Public (Browser + Server) | Supabase publishable/anon key (safe with RLS) |
| `GEMINI_API_KEY` | `.env.example`, `app/api/inventory/import/extract/route.ts` | Server-only | Primary Google Gemini API key |
| `GOOGLE_GEMINI_API_KEY` | `app/api/inventory/import/extract/route.ts` (added in `02d9ee1`) | Server-only | Alternate Gemini API key env var checked on Vercel |
| `GOOGLE_API_KEY` | `app/api/inventory/import/extract/route.ts` | Server-only | Fallback Google AI API key env var |
| `VERCEL_OIDC_TOKEN` | `.env.local` (pulled via Vercel CLI) | Local/Vercel | Vercel OIDC token for linked project CLI/tooling |

#### Scripts & Deployment Configs
- **`scripts/test-endpoints.mjs`**: Spawns `npm.cmd run dev` on `127.0.0.1:3000` and verifies HTTP status codes (`200`/`307`/`302`) for 12 routes without following redirects. *(Note: asserts `body.includes('VoltDesk')` on `/login`, which predates the `2fcbf71` rename to `Icon Builders`.)*
- **`scripts/test-smart-import.mjs`**: Tests `generateCsvTemplate`, `detectColumnMapping`, `normalizeUnit`, `XLSX` 250-row generation/parsing, `detectDuplicates`, `validateRow`, and probes `/dashboard/inventory/import` + `/api/inventory/import/extract` + `/api/inventory/import/save` against `localhost:3000`.
- **`vercel.json`**: `{ "$schema": "https://openapi.vercel.sh/vercel.json", "regions": ["bom1"] }`.
- **`.vercel/project.json`**: Links workspace to Vercel project `icon-builders-erp` (`projectId: "prj_nlrjBuoVWpypNsUkw05oebGgWvbQ"`, `orgId: "team_9kCOrWSydlglhYB0PJ72hQkf"`).
- **`next.config.ts`**: `poweredByHeader: false`, `compress: true`, `experimental: { optimizePackageImports: ["lucide-react"] }`.
- **`eslint.config.mjs`**: Ignores `.next/**`, `next-env.d.ts`, `node_modules/**`; extends `next/core-web-vitals` and `next/typescript`.

#### Discrepancies Register (Legacy Documentation vs. Actual Code)
Auditors and interviewees must **not** repeat inaccurate claims found in `DEVELOPMENT_LOG.md` or outdated checklists:
1. **`DEVELOPMENT_LOG.md` phantom tables:** Claims `business_members`, `reservations`, `project_material_returns`, `import_sessions`, and `import_rows` exist. **Actual:** None of those 5 tables exist; tenancy lives on `profiles`, reservations on `stock_reservations`, material issues/returns on `project_materials` + `stock_transactions`, and Smart Import is stateless in the database.
2. **`DEVELOPMENT_LOG.md` `SUPABASE_SERVICE_ROLE_KEY`:** Claims `/api/inventory/import/save` uses `SUPABASE_SERVICE_ROLE_KEY` and `NEXT_PUBLIC_APP_URL`. **Actual:** Neither variable exists anywhere in code; `/api/inventory/import/save` uses `createClient()` (`NEXT_PUBLIC_SUPABASE_ANON_KEY` + user cookies).
3. **`DEVELOPMENT_LOG.md` Smart Import inaccuracies:** Claims CSV uses `Papa Parse`, AI uses `Gemini 2.0 Flash`, and file limit is `10 MB`. **Actual:** Both CSV and XLSX use `xlsx` (SheetJS), AI uses `gemini-3.5-flash-lite`, and `MAX_FILE_SIZE` is `15 * 1024 * 1024` (15 MB).
4. **`DEVELOPMENT_LOG.md` routing & CSS inaccuracies:** Claims middleware redirects to `/auth/signin`, onboarding redirects to `/onboarding`, and CSS uses `.btn-primary` / `--color-accent` / CSS Modules. **Actual:** Auth route is `/login`, onboarding renders `<BusinessOnboarding />` inline on `/dashboard`, and styling uses global `app/globals.css` with `.primary-button` and `--blue: #246bfd`.
5. **`README.md` & `SETUP_CHECKLIST.md` migration list:** Only reference `0001` (`README.md`) or `0001`–`0005` (`SETUP_CHECKLIST.md`), omitting `0006_performance_indexes.sql` and `0007_cleanup_overloaded_rpcs.sql`.

#### Complete Git History (All 15 Commits, Oldest → Newest)
1. `1e9b1e3` (`v1-checkpoint` / `v1.0-checkpoint`) — Initial complete VoltDesk ERP (auth, dashboard, inventory, purchases, projects, customers, migrations `0001`–`0004`).
2. `ffc69cf` — Smart Product Import (CSV/XLSX SheetJS, Gemini Vision OCR, duplicate detection, 3 import modes).
3. `6cc0d2e` — Migration `0005_fix_product_delete_constraint.sql` (`price_history` FK `on delete cascade` + enhanced `soft_delete_product`).
4. `c195a66` — Added `DEVELOPMENT_LOG.md`.
5. `4ff1fb6` — Performance pass: `0006_performance_indexes.sql`, chunked parallel bulk import (`CONCURRENCY_CHUNK_SIZE = 6`), in-memory low-stock calculation, `useDeferredValue`, `next.config.ts` compression & icon optimization.
6. `42e13fc` — Fixed `0006_performance_indexes.sql` to match actual schema (`profiles(business_id)` instead of `business_members`, `price_history(..., effective_at desc)` instead of `recorded_at`, removed `project_material_returns`).
7. `c4bf77a` — Added `0007_cleanup_overloaded_rpcs.sql` (dropped 0002 RPC overloads), added `owner`/`manager` role guard to `extract/route.ts`, fixed `ProjectDetailClient`/`ProjectsListClient` `useEffect` prop sync after `router.refresh()`, handled Realtime `DELETE` & `is_active` in `RealtimeLowStockBanner`, fixed `CategoriesClient` FK `23503` message, added `suppliers`/`purchases` `business_id` filters.
8. `cd19bc7` — Added `USER_MANUAL.md` and `docs/manual-images/*.png`.
9. `2fcbf71` — Rebranded VoltDesk → Icon Builders on login, sidebar, and layout metadata.
10. `909c7c3` — Persistent dark mode (`themeInitScript`, `ThemeToggle`, `globals.css` dark tokens).
11. `7eda4d9` — Added `.next/**` and `next-env.d.ts` ignores to `eslint.config.mjs`.
12. `02d9ee1` — Added `app/icon.svg` and `GOOGLE_GEMINI_API_KEY` env var fallback in `extract/route.ts`.
13. `81ac85a` — Updated Gemini Vision model from `gemini-2.5-flash` to `gemini-3.5-flash-lite`.
14. `f0e3fc4` — Responsive collapsible sidebar drawer for mobile & tablet (`use-drawer.ts`, `globals.css`, `DashboardShell`, `InventoryShellClient`).
15. `eb5abb5` — Added `vercel.json` pinning serverless function execution to `bom1` (Mumbai).

---

## Section 2: System Architecture & Data Flow

### 2.1 Problem Solved, Intended Users & Core Modules

#### Problem Solved
Small-to-medium electrical contractors in India routinely manage procurement and job-site consumption using fragmented spreadsheets, paper supplier bills, and WhatsApp messages—resulting in negative/inaccurate stock counts, stale cost valuations when copper wire or switchgear prices fluctuate, unreturned surplus materials on job sites, and zero multi-user audit trails. This ERP centralizes:
- **Multi-tenant warehouse inventory** localized for India (`INR`, `Asia/Kolkata`, GSTIN fields, electrical units like `pcs`, `meters`, `roll`, `box`, `kg`, `set`).
- **Atomic Moving Weighted Average Cost (WAC)** valuation on supplier purchases so project costing reflects blended procurement cost.
- **Job-site material accountability** tracking gross issued, surplus returned, net on-site quantities, and cost snapshots per project.
- **AI + Spreadsheet Smart Import** so contractors can onboard legacy Excel sheets or snap photos/PDFs of handwritten or printed supplier bills.

#### Intended Users & RBAC Roles
The schema enum `public.app_role` defines four roles: `'owner' | 'manager' | 'employee' | 'accountant'`:
- **`owner`**: Created automatically via `create_business()` during onboarding; full read/write/delete authority across the business.
- **`manager`**: Operational admin (`is_business_admin() = true`); can manage products, categories, suppliers, purchases, customers, projects, and Smart Import. Cannot hard/direct-delete tables gated solely to `owner` RLS policies (except via `SECURITY DEFINER` `soft_delete_product` since `0005`).
- **`employee` / `accountant`**: Read access to all business records via RLS `SELECT` policies; restricted from admin write UIs and `is_business_admin()` RPCs (note: see Section 5.6 for a verified gap on `issue_project_material` / `return_project_material`).

#### Implemented Core Modules
1. **Authentication & Business Onboarding:** `/login`, `/auth/callback`, `/auth/reset-password`, `/auth/signout`, `<BusinessOnboarding />`.
2. **Executive Overview Dashboard:** `/dashboard` (`DashboardPage` + `DashboardShell`).
3. **Product Catalogue, Stock Adjustments & Audit History:** `/dashboard/inventory`, `/new`, `/[id]` (`ProductListClient`, `ProductFormClient`, `ProductDetailClient`, `StockLedger`, `PriceHistoryTable`, `RealtimeLowStockBanner`).
4. **Categories & Suppliers Directories:** `/dashboard/inventory/categories`, `/dashboard/inventory/suppliers`.
5. **Multi-Line Purchase Orders & WAC Engine:** `/dashboard/inventory/purchases`, `/dashboard/inventory/purchases/new`.
6. **Projects / Work Orders & Site Material Ledger:** `/dashboard/projects`, `/dashboard/projects/[id]`.
7. **Customers / Clients Directory:** `/dashboard/customers`.
8. **AI & Spreadsheet Smart Import:** `/dashboard/inventory/import`, `/api/inventory/import/extract`, `/api/inventory/import/save`.

---

### 2.2 System Architecture Diagram

This application uses a **hybrid dual-path architecture**:
1. **Server-mediated path:** Browser → Vercel Edge Middleware (`middleware.ts`) → Vercel Node.js Serverless (`bom1`, SSR Pages & API Routes) → Supabase (`GoTrue` Auth / `PostgREST` / `PostgreSQL`) and Google Gemini API.
2. **Direct Browser-to-Supabase path:** Browser (`createBrowserClient`) → Supabase Auth (login, signup, OAuth, password reset), PostgREST (`supabase.rpc(...)`, `stock_transactions`, `price_history`, `purchase_items`, category/supplier deletes), and Supabase Realtime WebSockets (`postgres_changes` on `public.products`).

```mermaid
flowchart LR
    subgraph Client["User Browser (React 19 + Client Components)"]
        UI["UI Shells & Client Forms\n(useDeferredValue, xlsx SheetJS)"]
        BrowserSB["@supabase/ssr\ncreateBrowserClient()"]
        WS["Supabase Realtime\nWebSocket Client"]
    end

    subgraph Vercel["Vercel Platform (Production: icon-builders-erp)"]
        Edge["Vercel Edge Network\nmiddleware.ts\n(Token Refresh & Route Guard)"]
        NodeSSR["Node.js Serverless (bom1 - Mumbai)\nSSR Pages (/dashboard/**)\ncreateServerClient()"]
        NodeAPI["Node.js Serverless (bom1 - Mumbai)\n/api/inventory/import/extract\n/api/inventory/import/save"]
    end

    subgraph Supabase["Supabase Cloud (inventory-india | ap-south-1 Mumbai)"]
        GoTrue["Supabase Auth (GoTrue)\nJWT + Refresh Tokens + Google OAuth"]
        PostgREST["PostgREST Data & RPC API\nRLS Enforcement"]
        Realtime["Supabase Realtime\nWAL -> postgres_changes"]
        PG[("PostgreSQL 15\n17 Tables, 1 View, 2 Triggers\nSECURITY DEFINER RPCs")]
    end

    Gemini["Google Gemini API\ngemini-3.5-flash-lite\n(@google/genai)"]

    UI -->|"HTTPS Page Nav & /api Fetch"| Edge
    Edge -->|"supabase.auth.getUser()\nRefresh Cookies"| GoTrue
    Edge -->|"NextResponse.next() + Updated Cookies"| NodeSSR
    Edge -->|"Pass-through to Route Handler"| NodeAPI

    NodeSSR -->|"getUser() + Parallel SELECTs"| GoTrue
    NodeSSR -->|"RLS-scoped Queries"| PostgREST
    NodeAPI -->|"getUser() + profile Check"| GoTrue
    NodeAPI -->|"upsert_category, upsert_product\nadjust_stock, purchase_stock"| PostgREST
    NodeAPI -->|"Base64 Image/PDF + JSON Schema"| Gemini

    UI -->|"Auth, RPC Mutations & Ledger Reads"| BrowserSB
    BrowserSB -->|"HTTPS + Anon Key + Cookie JWT"| GoTrue
    BrowserSB -->|"HTTPS RPCs & Table Queries"| PostgREST
    WS <-->|"WSS Channel (business_id filter)"| Realtime

    PostgREST --> PG
    GoTrue --> PG
    PG -->|"Logical Replication"| Realtime
```

---

### 2.3 Frontend-to-Backend & Next.js-to-Supabase Communication

#### Frontend-to-Backend Patterns
1. **Direct Browser-to-Supabase RPC & PostgREST (`lib/supabase/client.ts`):** Used for almost all user-initiated mutations (`create_business`, `upsert_product`, `soft_delete_product`, `adjust_stock`, `upsert_category`, `upsert_supplier`, `purchase_stock`, `upsert_customer`, `upsert_project`, `issue_project_material`, `return_project_material`), direct deletes (`categories`, `suppliers`), and lazy-loaded secondary tabs/modals (`StockLedger`, `PriceHistoryTable`, `PurchasesClient` line items). After mutation, components update local React state and/or call `router.refresh()`.
2. **Browser `fetch()` to Next.js Route Handlers:** Used only in Smart Import (`/api/inventory/import/extract` for multipart FormData OCR so the Gemini API key stays server-side, and `/api/inventory/import/save` to orchestrate chunked parallel RPC execution across categories, products, stock adjustments, and purchase creation).
3. **App Router SSR Navigation & `router.refresh()`:** Server Components re-fetch fresh data on navigation or `router.refresh()` and stream RSC payloads over HTTPS.

#### Next.js-to-Supabase Communication (`@supabase/ssr`)
- **Cookie-based session sharing:** Unlike the legacy `localStorage`-based `@supabase/supabase-js` pattern, `@supabase/ssr` stores the Supabase session (`sb-<project-ref>-auth-token` chunked cookies) in HTTP cookies accessible to both the browser (`createBrowserClient`) and Next.js Edge/Node servers (`createServerClient`).
- **Node.js `createServerClient` (`lib/supabase/server.ts`):** Reads cookies via `await cookies()` (Next.js 15 async Dynamic API). Its `setAll()` wraps `cookieStore.set(...)` in `try { ... } catch {}` because Next.js Server Components cannot mutate response headers during rendering—relying on `middleware.ts` to refresh and persist rotated cookies beforehand.

---

### 2.4 End-to-End Request & Data-Flow Diagrams

#### Flow 1: Authenticated SSR Page Load & Session Validation (`/dashboard/inventory`)

```mermaid
sequenceDiagram
    autonumber
    actor User as Contractor (Browser)
    participant Edge as Vercel Edge (middleware.ts)
    participant SSR as Node.js SSR (bom1)<br/>InventoryPage + InventoryShell
    participant Auth as Supabase Auth (ap-south-1)
    participant DB as PostgREST / Postgres (ap-south-1)

    User->>Edge: GET /dashboard/inventory (with sb-* cookies)
    Edge->>Auth: supabase.auth.getUser()
    alt Access token expired, refresh token valid
        Auth-->>Edge: Rotated session + verified user
        Edge->>Edge: Update request & response cookies
    else Unauthenticated / invalid
        Auth-->>Edge: user = null
        Edge-->>User: 307 Redirect -> /login
    end

    Edge->>SSR: Forward request with fresh cookies
    SSR->>Auth: InventoryShell & InventoryPage: getUser()
    SSR->>DB: SELECT role, business_id FROM profiles WHERE id = user.id
    alt business_id is NULL
        SSR-->>User: Redirect /dashboard (<BusinessOnboarding />)
    end

    par Parallel Indexed Queries (Promise.all)
        SSR->>DB: SELECT ... FROM products WHERE is_active=true AND business_id=...
        SSR->>DB: SELECT ... FROM categories WHERE business_id=...
    end
    DB-->>SSR: Filtered rows (RLS enforces business_id = current_business_id())
    SSR->>SSR: Derive lowStockProducts in-memory (0ms DB overhead)
    SSR-->>User: Stream HTML + RSC payload hydrating ProductListClient
    User->>DB: Open Realtime WebSocket (products:business_id=eq.<id>)
```

#### Flow 2: Login, Signup Verification, Google OAuth, Password Reset & Logout

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant LoginUI as /login (LoginForm)
    participant Callback as /auth/callback (Route Handler)
    participant ResetUI as /auth/reset-password
    participant Signout as /auth/signout (POST)
    participant Auth as Supabase GoTrue + Google OAuth

    alt Email/Password Sign In
        User->>LoginUI: Submit email + password
        LoginUI->>Auth: signInWithPassword({ email, password })
        Auth-->>LoginUI: Session cookies set by createBrowserClient
        LoginUI-->>User: router.push("/dashboard") + router.refresh()
    else Email/Password Sign Up
        User->>LoginUI: Submit fullName, email, password
        LoginUI->>Auth: signUp({ email, password, options: { data: { full_name }, emailRedirectTo: "/auth/callback" } })
        Auth-->>LoginUI: user created (on_auth_user_created trigger -> profiles row), session=null
        LoginUI-->>User: Render "Check your email" + Resend button
        User->>Callback: Click email link -> GET /auth/callback?code=...
        Callback->>Auth: exchangeCodeForSession(code)
        Callback-->>User: 302 Redirect -> /dashboard
    else Google OAuth
        User->>LoginUI: Click "Continue with Google"
        LoginUI->>Auth: signInWithOAuth({ provider: "google", redirectTo: "/auth/callback" })
        Auth-->>User: Redirect to Google Consent -> Supabase /auth/v1/callback -> /auth/callback?code=...
        Callback->>Auth: exchangeCodeForSession(code)
        Callback-->>User: 302 Redirect -> /dashboard
    else Forgot & Reset Password
        User->>LoginUI: Submit email in "forgot" mode
        LoginUI->>Auth: resetPasswordForEmail(email, { redirectTo: "/auth/callback?next=/auth/reset-password" })
        User->>Callback: Click recovery email -> GET /auth/callback?code=...&next=/auth/reset-password
        Callback->>Auth: exchangeCodeForSession(code)
        Callback-->>User: Redirect -> /auth/reset-password (safeNext validated)
        User->>ResetUI: Submit new password
        ResetUI->>Auth: updateUser({ password })
        ResetUI-->>User: Redirect -> /dashboard
    else Sign Out
        User->>LoginUI: Click Sign Out (Shell) or POST /auth/signout
        LoginUI->>Auth: supabase.auth.signOut()
        Signout->>Auth: supabase.auth.signOut() -> 302 /login
    end
```

#### Flow 3: Atomic Stock Mutation via RPC + Realtime Broadcast (Purchase Order / Material Issue / Return)

```mermaid
sequenceDiagram
    autonumber
    actor Manager as Manager / Owner Browser
    actor Viewer as Second Open Tab (ProductListClient)
    participant PostgREST as Supabase PostgREST
    participant RPC as PostgreSQL SECURITY DEFINER RPC<br/>(purchase_stock / issue_project_material)
    participant Realtime as Supabase Realtime

    Manager->>PostgREST: supabase.rpc("purchase_stock", { p_items, ... })
    PostgREST->>RPC: Execute inside single ACID transaction
    RPC->>RPC: Verify current_business_id() & is_business_admin()
    RPC->>RPC: INSERT INTO purchases (header)
    loop For each item in p_items
        RPC->>RPC: SELECT ... FROM products WHERE id=... AND business_id=b FOR UPDATE
        RPC->>RPC: Compute Moving WAC = ((cur_stock * cur_cost) + (qty * unit_cost)) / (cur_stock + qty)
        RPC->>RPC: UPDATE products SET current_stock += qty, cost_price = wac, latest_purchase_price = unit_cost
        Note over RPC: BEFORE UPDATE trigger fires: products_capture_price_changes()<br/>inserts row into price_history if cost_price changed
        RPC->>RPC: INSERT INTO stock_transactions ('purchase', qty, unit_cost)
    end
    RPC->>RPC: UPDATE purchases SET subtotal, total_amount; INSERT INTO audit_logs
    RPC-->>PostgREST: Return purchase_id (COMMIT)
    PostgREST-->>Manager: 200 OK (purchase_id) -> router.push("/dashboard/inventory/purchases")
    RPC--)Realtime: WAL change on public.products
    Realtime--)Viewer: WebSocket UPDATE payload -> update product stock & low-stock banner
```

#### Flow 4: Smart Import AI/Spreadsheet Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Manager / Owner Browser
    participant Wizard as SmartImportClient.tsx
    participant ExtractAPI as POST /api/inventory/import/extract
    participant Gemini as Google Gemini API<br/>(gemini-3.5-flash-lite)
    participant SaveAPI as POST /api/inventory/import/save
    participant DB as Supabase PostgreSQL

    User->>Wizard: Select mode (catalogue / opening_stock / purchase) & drop file
    alt .CSV / .XLSX / .XLS (Client-side)
        Wizard->>Wizard: XLSX.read(arrayBuffer) -> sheet_to_json()
        Wizard->>Wizard: detectColumnMapping(headers) -> auto-map or Step 2 manual map
    else .JPG / .PNG / .WEBP / .PDF (<= 15 MB)
        Wizard->>ExtractAPI: POST multipart/form-data
        ExtractAPI->>DB: getUser() + profiles role check ('owner'|'manager')
        alt API key configured
            ExtractAPI->>Gemini: generateContent(base64Data, responseSchema)
            Gemini-->>ExtractAPI: Structured JSON items + invoiceMeta
        else Missing key or GenAI error
            ExtractAPI->>ExtractAPI: handleHeuristicExtraction() fallback
        end
        ExtractAPI-->>Wizard: { success, method, items, invoiceMeta }
    end

    Wizard->>Wizard: validateRow() + detectDuplicates() vs existingProducts
    User->>Wizard: Review/edit Step 3 preview table & click Confirm & Import
    Wizard->>SaveAPI: POST JSON { mode, items, supplierId, purchaseNumber, purchaseDate }
    SaveAPI->>DB: getUser() + profiles role check ('owner'|'manager')
    SaveAPI->>DB: SELECT existing categories + Promise.all(upsert_category for missing)
    loop Chunks of CONCURRENCY_CHUNK_SIZE = 6
        SaveAPI->>DB: Promise.all(upsert_product [+ adjust_stock if opening_stock update])
    end
    opt mode === 'purchase' and purchaseLineItems.length > 0
        SaveAPI->>DB: supabase.rpc('purchase_stock', { p_items: purchaseLineItems, ... })
    end
    SaveAPI-->>Wizard: ImportResultSummary -> Step 4 Summary UI
```

---

### 2.5 Execution Runtimes Comparison

| Dimension | Browser Runtime | Vercel Edge Runtime (`middleware.ts`) | Vercel Node.js Serverless (`bom1`) |
| :--- | :--- | :--- | :--- |
| **Files Executed** | All `"use client"` components, `lib/supabase/client.ts`, `xlsx`, `column-detector.ts`, `duplicate-detector.ts` | `middleware.ts` | `app/**/page.tsx`, `app/**/layout.tsx`, `InventoryShell.tsx`, `app/auth/callback/route.ts`, `app/auth/signout/route.ts`, `app/api/inventory/import/*/route.ts` |
| **Network Location** | End-user device (India) | Nearest Vercel PoP to user (e.g., `BOM` Mumbai) | Pinned via `vercel.json` `"regions": ["bom1"]` (previously defaulted to `iad1` US East!) |
| **Supabase Client** | `createBrowserClient()` (`NEXT_PUBLIC_*`) | `createServerClient()` reading/writing `NextRequest`/`NextResponse` cookies | `createServerClient()` reading `await cookies()` from `next/headers` |
| **Key Capabilities** | DOM interaction, React state, local `xlsx` binary parsing, WebSocket Realtime, direct RPC calls | Sub-millisecond cold start, intercepts every matched request before SSR/static cache, refreshes auth cookies | Full Node.js APIs (`Buffer`, `@google/genai` SDK), `Promise.all` parallel DB fetching, 15 MB multipart upload parsing |
| **Constraints** | Cannot hold `GEMINI_API_KEY`; exposed to user devtools | No Node.js native modules (`Buffer`/fs), limited execution CPU budget, no direct TCP Postgres | Higher cold start than Edge; region must be explicitly pinned to match DB (`bom1` ↔ `ap-south-1`) |

---

### 2.6 Production Deployment Architecture

- **Frontend & BFF Compute:** Hosted on **Vercel** (`icon-builders-erp`, `https://icon-builders-erp.vercel.app`), linked via `.vercel/project.json`. `vercel.json` pins serverless compute to **`bom1` (Mumbai, India)**. `next.config.ts` strips `X-Powered-By`, enables gzip/brotli `compress: true`, and tree-shakes `lucide-react` via `experimental.optimizePackageImports`.
- **Database, Auth & Realtime:** Hosted on **Supabase** (`inventory-india`, ref `ikxmitcfglonnhgqwwqy`) in **AWS `ap-south-1` (Mumbai)**—co-located in the same metropolitan AWS region as Vercel `bom1`.
- **AI Extraction Upstream:** `app/api/inventory/import/extract/route.ts` calls Google's Gemini API (`gemini-3.5-flash-lite`) server-side using `GEMINI_API_KEY` / `GOOGLE_GEMINI_API_KEY` / `GOOGLE_API_KEY`.

---

## Section 3: Technology Stack Deep Dive

Every package in `package.json` and infrastructure service in the repository is analyzed below for interview depth.

### 3.1 Next.js 15 (`^15.2.0`)
- **What it is:** Full-stack React framework supporting the App Router, React Server Components (RSC), Route Handlers, and Edge Middleware.
- **Why selected:** Unifies SSR data fetching, cookie-authenticated API routes (for Gemini OCR), and client interactivity in a single TypeScript codebase with zero-config Vercel deployment.
- **Role in project:** Hosts all `/dashboard/**` SSR routes, `/login` + `/auth/*` routes, `/api/inventory/import/*` endpoints, and `middleware.ts`.
- **Practical internal mechanics:** In Next.js 15, `cookies()` and `params` are asynchronous Promises (`await cookies()` in `lib/supabase/server.ts`, `const { id } = await params` in `[id]/page.tsx`). Calling `cookies()` opts the route into dynamic SSR per request. Client navigation fetches RSC wire payloads; `router.refresh()` re-executes Server Components on the server and reconciles the client tree without losing React state (which necessitated the `useEffect` prop sync in `c4bf77a`).
- **Alternatives & why not selected:** Pure SPA (Vite + React Router) would lack server-side route gating and require a separate backend server to hide `GEMINI_API_KEY`; Pages Router (`getServerSideProps`) lacks nested layouts like `InventoryShell`.
- **Advantages & limitations:** *Pros:* Co-located SSR + API routes, streaming RSC, automatic code splitting. *Cons:* Dynamic SSR incurs per-request compute + DB round-trips unless co-located with Postgres; lack of `loading.tsx`/`error.tsx` currently means navigation waits on server queries without route-level skeletons.

### 3.2 React 19 (`^19.0.0` & `react-dom`)
- **What it is:** Component UI library with concurrent rendering and Server/Client Component split.
- **Why selected:** Paired with Next.js 15; concurrent hooks (`useDeferredValue`) keep client-side filtering smooth on large product/project/customer lists.
- **Role in project:** Powers Server Component shells and `"use client"` interactive views, using `useState`, `useEffect`, `useMemo`, `useRef`, `useCallback`, `useDeferredValue`, and `<Suspense>` (required in `app/login/page.tsx` around `useSearchParams()`).
- **Practical internal mechanics:** `useDeferredValue(search)` in `ProductListClient.tsx` (and `ProjectsListClient.tsx`, `CustomersClient.tsx`) lets React prioritize keystroke input updates over expensive `useMemo` array filtering on hundreds of rows.
- **Alternatives & why not selected:** Vue/Nuxt or SvelteKit would break ecosystem alignment with `@supabase/ssr` Next.js patterns and team React familiarity.
- **Advantages & limitations:** *Pros:* Concurrent responsiveness without external state libraries. *Cons:* Hydrating large tables requires careful windowing (`INITIAL_PAGE_SIZE = 50` in `ProductListClient.tsx`) and `useEffect` synchronization when parent Server Component props change on `router.refresh()`.

### 3.3 TypeScript 5 (`^5.7.3`)
- **What it is:** Statically typed superset of JavaScript configured with `"strict": true` in `tsconfig.json`.
- **Why selected:** Prevents shape mismatches across SQL RPCs, API payloads, and UI components.
- **Role in project:** Defines domain models (`lib/types/inventory.ts`, `lib/types/projects.ts`, `lib/types/import.ts`), Next.js `Route` signatures, and `satisfies ImportResultSummary` checks.
- **Practical internal mechanics:** `tsc` runs with `"noEmit": true` and `"paths": { "@/*": ["./*"] }`, while Next.js handles transpilation and ESLint (`eslint-config-next`) flags `@typescript-eslint/no-explicit-any` as warnings (several `as any` casts remain where Supabase joined relations can infer array vs. object shapes, e.g., `PurchasesPage`, `ProjectsPage`).
- **Alternatives & why not selected:** Plain JavaScript would silently allow `p_unit_cost` / `null` mismatches across 12+ PostgreSQL RPCs.
- **Advantages & limitations:** *Pros:* Compile-time safety across API boundaries. *Cons:* Supabase generated DB types (`supabase gen types`) are not used, so manual interfaces in `lib/types/` can drift from migrations (e.g., `Product` vs. joined `categories(name)`).

### 3.4 Supabase Platform (`@supabase/supabase-js` `^2.49.1`, `@supabase/ssr` `^0.6.1`)
- **What it is:** Open-source Backend-as-a-Service wrapping PostgreSQL, GoTrue (Auth), PostgREST (auto-generated REST/RPC API), and Realtime (Elixir/Phoenix WebSockets reading Postgres WAL).
- **Why selected:** Eliminates boilerplate CRUD REST endpoints while enforcing multi-tenant isolation in the database via RLS and providing built-in Email/OAuth auth and live stock updates.
- **Role in project:** Acts as the primary Auth provider, PostgREST query/RPC gateway, and Realtime WebSocket server.
- **Practical internal mechanics:** `@supabase/ssr` stores JWT access/refresh tokens in HTTP cookies. `supabase.from(...).select(...)` compiles into PostgREST HTTP requests carrying the `apikey` (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) and `Authorization: Bearer <user_jwt>` headers; `supabase.rpc(fn, args)` sends `POST /rest/v1/rpc/<fn>`.
- **Alternatives & why not selected:** Custom Express/NestJS + Prisma + Auth0 would require building auth, RBAC, audit logging, and WebSocket fan-out from scratch; Firebase/Firestore lacks relational ACID transactions, composite FKs, and SQL `GENERATED ALWAYS` columns needed for ERP accounting.
- **Advantages & limitations:** *Pros:* Rapid delivery, SQL-native ACID guarantees, Realtime WAL streaming. *Cons:* Client-side `.rpc()` bypasses Next.js API logs; PostgreSQL function overloading causes PostgREST ambiguity errors (`PGRST203`) if old signatures aren't dropped (`0007`).

### 3.5 PostgreSQL (on Supabase, with `pgcrypto`)
- **What it is:** Enterprise relational database with ACID transactions, row-level locking (`FOR UPDATE`), triggers, enums, partial indexes, and RLS.
- **Why selected:** Inventory and financial ledgers require strict invariants (`current_stock >= 0`, composite tenant FKs, atomic Moving WAC updates) that cannot be safely enforced in application code.
- **Role in project:** Hosts all 17 tables, 4 enums, 1 security-invoker view, 2 triggers, 16 database functions (11 PL/pgSQL transactional RPCs, 2 PL/pgSQL trigger functions, and 3 SQL STABLE helper functions), RLS policies, and performance indexes (`0001`–`0007`).
- **Practical internal mechanics:** `SECURITY DEFINER` RPCs execute with the privileges of the function owner (`postgres`) while pinning `set search_path = public` and checking `auth.uid()`, `current_business_id()`, and `is_business_admin()`. Row locks (`SELECT ... FOR UPDATE`) serialize concurrent mutations on the same product row while allowing concurrent operations on different products.
- **Alternatives & why not selected:** MongoDB/NoSQL lacks multi-table composite foreign keys and check constraints; SQLite doesn't suit multi-user cloud SaaS without extra replication infrastructure.
- **Advantages & limitations:** *Pros:* Zero race conditions on stock deduction, automatic `price_history` capture via `BEFORE UPDATE` trigger, tenant isolation even if an API route forgets a filter. *Cons:* Business logic in PL/pgSQL requires disciplined migration management (`0001`–`0007`) and careful overload cleanup (`0007`).

### 3.6 Vercel (Hosting, Edge Network & Serverless Functions)
- **What it is:** Cloud deployment platform for Next.js combining a global Edge Network (Edge Middleware/CDN) with regional Serverless Functions.
- **Why selected:** Native Next.js 15 support, preview/production CI/CD, and configurable function regions (`vercel.json`).
- **Role in project:** Serves `https://icon-builders-erp.vercel.app`, executes `middleware.ts` on the Edge PoP, and executes SSR pages + `/api/*` in Node.js Serverless Functions pinned to `bom1` (Mumbai).
- **Practical internal mechanics:** By default, Vercel deploys Node.js Serverless Functions to **`iad1` (Washington D.C., US East)** even when Edge Middleware runs at the user's nearest PoP (`BOM`). Adding `vercel.json` with `"regions": ["bom1"]` (commit `eb5abb5`) moved SSR and API compute next to Supabase `ap-south-1`.
- **Alternatives & why not selected:** AWS ECS/EC2 or self-hosted VPS requires managing Nginx, TLS, PM2/Docker, and CI/CD pipelines manually.
- **Advantages & limitations:** *Pros:* Zero-ops scaling, per-region pinning, instant rollbacks. *Cons:* Serverless cold starts, ephemeral filesystem, and cross-region latency traps if DB and function regions aren't matched.

### 3.7 `@google/genai` (`^3.4.0`, `gemini-3.5-flash-lite`)
- **What it is:** Official Google GenAI JavaScript SDK calling Gemini multimodal vision models.
- **Why selected:** Extracts structured line items from messy printed or handwritten electrical supplier bills and PDFs with strict JSON schema adherence.
- **Role in project:** Powers `POST /api/inventory/import/extract`, accepting base64 JPEG/PNG/WEBP/PDF up to 15 MB and returning typed `ExtractedProductRow[]` + `invoiceMeta`.
- **Practical internal mechanics:** Passes `inlineData` (base64 + mimeType) and an electrical-contractor-specific prompt alongside `config: { responseMimeType: 'application/json', responseSchema: { ... } }` so the model returns constrained JSON rather than free-form markdown. Model was upgraded from `gemini-2.5-flash` to `gemini-3.5-flash-lite` in `81ac85a` for speed/cost/availability.
- **Alternatives & why not selected:** Tesseract.js/traditional OCR struggles with unstructured invoice tables and handwritten slips; OpenAI Vision was not chosen due to native PDF inlineData support and cost efficiency of Flash-Lite.
- **Advantages & limitations:** *Pros:* Handles both images and PDFs with zero OCR template setup. *Cons:* External API latency/quota dependency (mitigated by `handleHeuristicExtraction` fallback), no rate-limiting on the route handler yet.

### 3.8 `xlsx` / SheetJS (`^0.18.5`)
- **What it is:** Pure-JavaScript spreadsheet parser and writer supporting `.csv`, `.xlsx`, and `.xls`.
- **Why selected:** Parses vendor Excel/CSV files directly in the user's browser without uploading raw spreadsheets to the server.
- **Role in project:** Used in `SmartImportClient.tsx` (`XLSX.read(buffer, { type: 'array' })` and `XLSX.utils.sheet_to_json`) and `scripts/test-smart-import.mjs`.
- **Practical internal mechanics:** Reads binary `File.arrayBuffer()` in browser memory, extracts `SheetNames[0]`, converts rows with `{ defval: '', raw: false }`, and feeds headers into `detectColumnMapping()`.
- **Alternatives & why not selected:** `papaparse` only parses CSV (not `.xlsx`/`.xls` binary workbooks); server-side parsing adds unnecessary upload bandwidth and serverless memory pressure.
- **Advantages & limitations:** *Pros:* Instant zero-upload parsing for CSV and Excel. *Cons:* Large client bundle chunk (~hundreds of KB, isolated to `/dashboard/inventory/import`) and parses only the first worksheet (`SheetNames[0]`).

### 3.9 `lucide-react` (`^0.468.0`)
- **What it is:** Tree-shakeable React SVG icon library.
- **Why selected:** Crisp, consistent line icons across navigation, KPI cards, forms, badges, and modals.
- **Role in project:** Used across all UI pages and components (`Zap`, `Package`, `ShoppingCart`, `Sparkles`, `Chrome`, etc.).
- **Practical internal mechanics:** `next.config.ts` enables `experimental: { optimizePackageImports: ["lucide-react"] }`, transforming barrel imports into direct per-icon module imports at build time to shrink bundle size.
- **Alternatives & why not selected:** Heroicons or FontAwesome had smaller/heavier icon sets.
- **Advantages & limitations:** *Pros:* Tiny per-icon SVG footprint with Next.js barrel optimization. *Cons:* None significant.

### 3.10 Custom CSS Design System (`app/globals.css`)
- **What it is:** Hand-crafted global CSS stylesheet using CSS custom properties (`--bg`, `--panel`, `--text`, `--muted`, `--line`, `--blue`, etc.), Google Fonts (`DM Sans`, `Manrope`), and `:root[data-theme="dark"]` overrides.
- **Why selected:** Zero build-time CSS framework overhead and full control over ERP density (compact tables, fixed 250px sidebar, responsive drawer breakpoints).
- **Role in project:** Styles every page, modal, badge, form, chart placeholder, and dark-mode theme across the app.
- **Practical internal mechanics:** `app/layout.tsx` executes a synchronous inline `<script>` in `<head>` before React hydrates to read `localStorage.getItem('theme')` or `prefers-color-scheme: dark` and set `data-theme="dark"`, eliminating light-to-dark flash (FOUC).
- **Alternatives & why not selected:** Tailwind CSS or Material UI were avoided to keep dependencies minimal.
- **Advantages & limitations:** *Pros:* Zero runtime CSS-in-JS cost. *Cons:* Global class names risk specificity collisions (e.g., `globals.css` still retains the minified `@media(max-width:760px)` block at line 3 before the newer `@media (max-width: 1023px)` and `@media (max-width: 767px)` blocks at lines 240–278, plus several inline `style={{...}}` objects in components).

### 3.11 `recharts` (`^2.15.1` — Installed, Currently Unused)
- **What it is:** Declarative React charting library built on D3.
- **Why selected:** Installed in `package.json` for planned historical inventory/revenue trend charts in the Dashboard Overview and Reports modules.
- **Role in project:** **Currently unused.** No component imports `recharts`; `DashboardShell` renders a static CSS bar chart (`.chart-bars`) with the note: *"Chart preview: historical trend reporting will be connected after transaction data is populated."*
- **Practical internal mechanics & interview note:** Because `recharts` is never imported, Next.js tree-shaking excludes it from client bundles, though keeping unused dependencies in `package.json` adds unnecessary `npm install` weight until Reports are built.

---
## Section 4: Database Deep Dive

### 4.1 Extensions & PostgreSQL Enums (`0001_initial_schema.sql`)

- **Extension:** `pgcrypto` (`create extension if not exists pgcrypto;`) providing `gen_random_uuid()`.
- **Enums (4):**
  1. `public.app_role`: `('owner', 'manager', 'employee', 'accountant')`
  2. `public.project_status`: `('planning', 'active', 'on_hold', 'completed', 'cancelled')`
  3. `public.stock_txn_type`: `('opening', 'purchase', 'reservation', 'reservation_release', 'issue', 'return', 'adjustment_in', 'adjustment_out', 'sale', 'reversal')`
  4. `public.invoice_status`: `('draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled')`

---

### 4.2 Complete Schema Inventory: All 17 Tables & 1 View (`0001`–`0005`)

A defining architectural pattern across this schema is **composite multi-tenant foreign keys `(id, business_id)`**. Every tenant-scoped parent table declares `unique(id, business_id)` so child tables enforce `foreign key(child_fk, business_id) references parent(id, business_id)`—making cross-tenant foreign-key references mathematically impossible even inside `SECURITY DEFINER` code.

| # | Table | Purpose | Key Columns, Types, Defaults & Generated Columns | PK, Composite FKs & Constraints |
| :--- | :--- | :--- | :--- | :--- |
| 1 | `businesses` | Tenant root company record | `id uuid` PK, `name text NOT NULL`, `legal_name`, `gstin`, `email`, `phone`, `address`, `city`, `state`, `pincode`, `currency text NOT NULL DEFAULT 'INR'`, `timezone text NOT NULL DEFAULT 'Asia/Kolkata'`, `owner_user_id uuid NOT NULL`, `created_at`, `updated_at` | `owner_user_id` → `auth.users(id) ON DELETE RESTRICT` |
| 2 | `profiles` | App user profile & tenant binding (1:1 with `auth.users`) | `id uuid` PK, `business_id uuid`, `full_name text`, `role app_role NOT NULL DEFAULT 'employee'`, `is_active boolean NOT NULL DEFAULT true`, `created_at`, `updated_at` | `id` → `auth.users(id) ON DELETE CASCADE`; `business_id` → `businesses(id) ON DELETE SET NULL` |
| 3 | `categories` | Product grouping per tenant | `id uuid` PK, `business_id uuid NOT NULL`, `name text NOT NULL`, `description text`, `created_at` | `business_id` → `businesses(id) ON DELETE CASCADE`; `UNIQUE(business_id, name)`; `UNIQUE(id, business_id)` |
| 4 | `suppliers` | Vendor directory per tenant | `id uuid` PK, `business_id uuid NOT NULL`, `name text NOT NULL`, `contact_person`, `phone`, `email`, `gstin`, `address`, `notes`, `created_at` | `business_id` → `businesses(id) ON DELETE CASCADE`; `UNIQUE(id, business_id)` |
| 5 | `products` | Electrical catalogue & live stock/cost balances | `id uuid` PK, `business_id uuid NOT NULL`, `category_id uuid`, `sku text`, `name text NOT NULL`, `description text`, `unit text NOT NULL DEFAULT 'pcs'`, `current_stock numeric(14,3) NOT NULL DEFAULT 0`, `reserved_stock numeric(14,3) NOT NULL DEFAULT 0`, `minimum_stock numeric(14,3) NOT NULL DEFAULT 0`, `cost_price numeric(14,2) NOT NULL DEFAULT 0`, `selling_price numeric(14,2) NOT NULL DEFAULT 0`, **`latest_purchase_price numeric(14,2) NOT NULL DEFAULT 0`** *(added `0003`)*, `is_active boolean NOT NULL DEFAULT true`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` | `CHECK(current_stock >= 0)`, `CHECK(reserved_stock >= 0)`, `CHECK(minimum_stock >= 0)`, `CHECK(cost_price >= 0)`, `CHECK(selling_price >= 0)`, `CHECK(latest_purchase_price >= 0)`; FK `(category_id, business_id)` → `categories(id, business_id)`; `UNIQUE(id, business_id)`; `UNIQUE(business_id, sku)` |
| 6 | `price_history` | Immutable audit log of cost/selling price changes | `id uuid` PK, `business_id uuid NOT NULL`, `product_id uuid NOT NULL`, `price_type text NOT NULL`, `old_price numeric(14,2)`, `new_price numeric(14,2) NOT NULL`, `changed_by uuid`, `effective_at timestamptz NOT NULL DEFAULT now()`, `note text` | `CHECK(price_type IN ('cost','selling'))`; `CHECK(new_price >= 0)`; `changed_by` → `auth.users(id)`; FK `(product_id, business_id)` → `products(id, business_id)` **altered to `ON DELETE CASCADE` in `0005`** |
| 7 | `customers` | Client/builder directory | `id uuid` PK, `business_id uuid NOT NULL`, `name text NOT NULL`, `phone`, `email`, `gstin`, `billing_address`, `shipping_address`, `notes`, `created_at timestamptz NOT NULL DEFAULT now()` | `business_id` → `businesses(id) ON DELETE CASCADE`; `UNIQUE(id, business_id)` |
| 8 | `projects` | Job sites / electrical work orders | `id uuid` PK, `business_id uuid NOT NULL`, `customer_id uuid`, `project_code text NOT NULL`, `name text NOT NULL`, `site_address`, `start_date date`, `expected_end_date date`, `status project_status NOT NULL DEFAULT 'planning'`, `notes`, `created_by uuid`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` | FK `(customer_id, business_id)` → `customers(id, business_id)`; `UNIQUE(id, business_id)`; `UNIQUE(business_id, project_code)` |
| 9 | `purchases` | Supplier purchase bill headers | `id uuid` PK, `business_id uuid NOT NULL`, `supplier_id uuid`, `purchase_number text NOT NULL`, `purchase_date date NOT NULL DEFAULT current_date`, `subtotal numeric(14,2) NOT NULL DEFAULT 0`, **`discount_amount numeric(14,2) NOT NULL DEFAULT 0`** *(added `0003`)*, `tax_amount numeric(14,2) NOT NULL DEFAULT 0`, `other_charges numeric(14,2) NOT NULL DEFAULT 0`, `total_amount numeric(14,2) NOT NULL DEFAULT 0`, **`payment_status text NOT NULL DEFAULT 'paid'`** *(added `0003`)*, `notes`, `created_by uuid`, `created_at timestamptz NOT NULL DEFAULT now()` | `CHECK(discount_amount >= 0)`; `CHECK(payment_status IN ('paid','unpaid','partially_paid'))`; FK `(supplier_id, business_id)` → `suppliers(id, business_id)`; `UNIQUE(id, business_id)`; `UNIQUE(business_id, purchase_number)` |
| 10 | `purchase_items` | Line items per purchase bill | `id uuid` PK, `business_id uuid NOT NULL`, `purchase_id uuid NOT NULL`, `product_id uuid NOT NULL`, `quantity numeric(14,3) NOT NULL`, `unit_cost numeric(14,2) NOT NULL`, **`line_total numeric(14,2) GENERATED ALWAYS AS (round(quantity * unit_cost, 2)) STORED`** | `CHECK(quantity > 0)`; `CHECK(unit_cost >= 0)`; FKs `(purchase_id, business_id)` → `purchases`, `(product_id, business_id)` → `products` |
| 11 | `stock_reservations` | Schema-level project stock holds *(no UI/RPC yet)* | `id uuid` PK, `business_id uuid NOT NULL`, `project_id uuid NOT NULL`, `product_id uuid NOT NULL`, `quantity numeric(14,3) NOT NULL`, `status text NOT NULL DEFAULT 'active'`, `created_by uuid`, `created_at timestamptz NOT NULL DEFAULT now()` | `CHECK(quantity > 0)`; `CHECK(status IN ('active','released','issued'))`; FKs to `projects` & `products`; `UNIQUE(id, business_id)` |
| 12 | `stock_transactions` | Immutable append-only inventory ledger | `id uuid` PK, `business_id uuid NOT NULL`, `product_id uuid NOT NULL`, `project_id uuid`, `transaction_type stock_txn_type NOT NULL`, `quantity numeric(14,3) NOT NULL`, `unit_cost numeric(14,2) NOT NULL DEFAULT 0`, `reference_table text`, `reference_id uuid`, `notes text`, `created_by uuid`, `created_at timestamptz NOT NULL DEFAULT now()` | `CHECK(quantity > 0)`; FKs `(product_id, business_id)` → `products`, `(project_id, business_id)` → `projects` |
| 13 | `project_materials` | Aggregated net issued/returned materials per project+product | `id uuid` PK, `business_id uuid NOT NULL`, `project_id uuid NOT NULL`, `product_id uuid NOT NULL`, `quantity_issued numeric(14,3) NOT NULL DEFAULT 0`, `quantity_returned numeric(14,3) NOT NULL DEFAULT 0`, `unit_cost_snapshot numeric(14,2) NOT NULL DEFAULT 0`, `notes text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` | `CHECK(quantity_issued >= 0)`; `CHECK(quantity_returned >= 0)`; `UNIQUE(project_id, product_id)`; FKs to `projects` & `products` |
| 14 | `invoices` | Schema-level customer billing headers *(read on dashboard KPI only; no write UI)* | `id uuid` PK, `business_id uuid NOT NULL`, `project_id uuid`, `customer_id uuid NOT NULL`, `invoice_number text NOT NULL`, `invoice_date date NOT NULL DEFAULT current_date`, `due_date date`, `status invoice_status NOT NULL DEFAULT 'draft'`, `payment_status text NOT NULL DEFAULT 'unpaid'`, `material_subtotal numeric(14,2) NOT NULL DEFAULT 0`, `labour_charges numeric(14,2) NOT NULL DEFAULT 0`, `additional_charges numeric(14,2) NOT NULL DEFAULT 0`, `discount_type text`, `discount_value numeric(14,2) NOT NULL DEFAULT 0`, `tax_rate numeric(7,3) NOT NULL DEFAULT 0`, `tax_amount numeric(14,2) NOT NULL DEFAULT 0`, `total_amount numeric(14,2) NOT NULL DEFAULT 0`, `amount_paid numeric(14,2) NOT NULL DEFAULT 0`, `notes text`, `terms text`, `created_by uuid`, `issued_at timestamptz`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()` | `CHECK(payment_status IN ('unpaid','partially_paid','paid'))`; `CHECK(discount_type IN ('amount','percent'))`; FKs to `projects` & `customers`; `UNIQUE(id, business_id)`; `UNIQUE(business_id, invoice_number)` |
| 15 | `invoice_items` | Schema-level invoice line snapshots *(no UI)* | `id uuid` PK, `business_id uuid NOT NULL`, `invoice_id uuid NOT NULL`, `product_id uuid`, `description text NOT NULL`, `unit text NOT NULL DEFAULT 'pcs'`, `quantity numeric(14,3) NOT NULL`, `unit_price numeric(14,2) NOT NULL`, `unit_cost_snapshot numeric(14,2) NOT NULL DEFAULT 0`, **`line_total numeric(14,2) GENERATED ALWAYS AS (round(quantity * unit_price, 2)) STORED`** | `CHECK(quantity > 0)`; `CHECK(unit_price >= 0)`; FKs to `invoices` & `products` |
| 16 | `payments` | Schema-level customer payment receipts *(no UI)* | `id uuid` PK, `business_id uuid NOT NULL`, `invoice_id uuid NOT NULL`, `amount numeric(14,2) NOT NULL`, `payment_date date NOT NULL DEFAULT current_date`, `method text`, `reference_number text`, `notes text`, `received_by uuid`, `created_at timestamptz NOT NULL DEFAULT now()` | `CHECK(amount > 0)`; FK `(invoice_id, business_id)` → `invoices` |
| 17 | `audit_logs` | JSONB operational audit trail | `id uuid` PK, `business_id uuid NOT NULL`, `actor_id uuid`, `action text NOT NULL`, `entity_type text NOT NULL`, `entity_id uuid`, `details jsonb NOT NULL DEFAULT '{}'::jsonb`, `created_at timestamptz NOT NULL DEFAULT now()` | `business_id` → `businesses(id) ON DELETE CASCADE`; `actor_id` → `auth.users(id)` |

#### View (`0002_inventory_rpcs.sql`)
- **`public.low_stock_products`** (`with (security_invoker = true)`): Joins `products` (`is_active = true`, `minimum_stock > 0`, `current_stock <= minimum_stock`) with `categories` on `(id, business_id)`. Using `security_invoker = true` guarantees PostgreSQL evaluates RLS policies against the querying user rather than bypassing RLS as the view owner. *(Note: `app/dashboard/inventory/page.tsx` currently derives low stock in-memory from its `products` fetch instead of querying this view directly to eliminate an extra DB round-trip.)*

---

### 4.3 Relationships & Entity-Relationship (ER) Diagram

- **1:1:** `auth.users` ↔ `public.profiles` (`profiles.id` is both PK and FK to `auth.users.id`; auto-created by `on_auth_user_created` trigger).
- **1:N:** `businesses` → all 15 tenant-scoped tables + `profiles`; `categories` → `products`; `suppliers` → `purchases`; `customers` → `projects` and `invoices`; `purchases` → `purchase_items`; `invoices` → `invoice_items` and `payments`; `products` → `price_history` and `stock_transactions`; `projects` → `stock_transactions` and `invoices`.
- **M:N (via junction tables):**
  - `projects` ↔ `products` via `project_materials` (`UNIQUE(project_id, product_id)`, tracking issued/returned totals & snapshot cost).
  - `projects` ↔ `products` via `stock_reservations` (holding reserved quantities prior to issue).
  - `purchases` ↔ `products` via `purchase_items`.
  - `invoices` ↔ `products` via `invoice_items`.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 id"
    AUTH_USERS ||--o{ BUSINESSES : "owns (owner_user_id)"
    BUSINESSES ||--o{ PROFILES : "employs (business_id)"
    BUSINESSES ||--o{ CATEGORIES : "has"
    BUSINESSES ||--o{ SUPPLIERS : "has"
    BUSINESSES ||--o{ PRODUCTS : "has"
    BUSINESSES ||--o{ CUSTOMERS : "has"
    BUSINESSES ||--o{ PROJECTS : "has"
    BUSINESSES ||--o{ PURCHASES : "has"
    BUSINESSES ||--o{ INVOICES : "has"
    BUSINESSES ||--o{ AUDIT_LOGS : "records"

    CATEGORIES ||--o{ PRODUCTS : "classifies"
    PRODUCTS ||--o{ PRICE_HISTORY : "logs (cascade)"
    PRODUCTS ||--o{ STOCK_TRANSACTIONS : "ledger"

    SUPPLIERS ||--o{ PURCHASES : "supplies"
    PURCHASES ||--o{ PURCHASE_ITEMS : "contains"
    PRODUCTS ||--o{ PURCHASE_ITEMS : "purchased in"

    CUSTOMERS ||--o{ PROJECTS : "commissions"
    CUSTOMERS ||--o{ INVOICES : "billed on"

    PROJECTS ||--o{ PROJECT_MATERIALS : "consumes"
    PRODUCTS ||--o{ PROJECT_MATERIALS : "issued to"
    PROJECTS ||--o{ STOCK_RESERVATIONS : "reserves"
    PRODUCTS ||--o{ STOCK_RESERVATIONS : "reserved for"
    PROJECTS ||--o{ STOCK_TRANSACTIONS : "site movements"

    PROJECTS ||--o{ INVOICES : "billed for"
    INVOICES ||--o{ INVOICE_ITEMS : "lines"
    PRODUCTS ||--o{ INVOICE_ITEMS : "referenced by"
    INVOICES ||--o{ PAYMENTS : "settled by"
```

---

### 4.4 Indexes Inventory (`0001`, `0002`, `0006` & `42e13fc` Fix)

| Migration | Index Name | Target & Columns | Partial Predicate / Purpose |
| :--- | :--- | :--- | :--- |
| `0001` | `products_business_name_idx` | `products(business_id, name)` | Tenant-scoped alphabetical product list |
| `0001` | `products_low_stock_idx` | `products(business_id, current_stock, minimum_stock)` | Low-stock scans |
| `0001` | `stock_transactions_business_date_idx` | `stock_transactions(business_id, created_at desc)` | Business-wide ledger timeline |
| `0001` | `stock_transactions_product_idx` | `stock_transactions(business_id, product_id, created_at desc)` | Paginated `StockLedger.tsx` query |
| `0001` | `projects_business_status_idx` | `projects(business_id, status)` | Active project count (`DashboardPage`) & status filter |
| `0001` | `invoices_business_date_idx` | `invoices(business_id, invoice_date desc)` | Invoice timeline |
| `0001` | `invoices_business_status_idx` | `invoices(business_id, payment_status)` | Outstanding balance queries |
| `0001` | `payments_invoice_idx` | `payments(business_id, invoice_id)` | Invoice payment lookups |
| `0002` | `purchases_business_date_idx` | `purchases(business_id, purchase_date desc)` | `PurchasesPage` recent POs |
| `0002` | `purchase_items_product_idx` | `purchase_items(business_id, product_id)` | Product purchase history |
| `0002` | `suppliers_business_idx` | `suppliers(business_id)` | `SuppliersPage` |
| `0002` | `categories_business_idx` | `categories(business_id)` | `CategoriesPage` |
| `0006` | `idx_profiles_business` | `profiles(business_id)` | Fast tenant profile resolution (`42e13fc` fixed from non-existent `business_members`) |
| `0006` | `idx_products_active_biz_name` | `products(business_id, name)` | `WHERE is_active = true` — shrinks index to active SKUs only |
| `0006` | `idx_products_active_sku` | `products(business_id, sku)` | `WHERE is_active = true AND sku IS NOT NULL` |
| `0006` | `idx_products_active_category` | `products(business_id, category_id)` | `WHERE is_active = true` |
| `0006` | `idx_products_active_low_stock` | `products(business_id, current_stock, minimum_stock)` | `WHERE is_active = true AND minimum_stock > 0 AND current_stock <= minimum_stock` |
| `0006` | `idx_price_history_prod_effective` | `price_history(product_id, business_id, effective_at desc)` | `PriceHistoryTable.tsx` (`42e13fc` fixed column from `recorded_at` to `effective_at`) |
| `0006` | `idx_projects_biz_created` | `projects(business_id, created_at desc)` | `ProjectsPage` sort |
| `0006` | `idx_projects_biz_customer` | `projects(business_id, customer_id)` | Client project lookup |
| `0006` | `idx_project_materials_prod_biz` | `project_materials(product_id, business_id)` | `soft_delete_product` history check & product usage |
| `0006` | `idx_purchases_biz_supplier` | `purchases(business_id, supplier_id, purchase_date desc)` | Supplier purchase history |
| `0006` | `idx_purchases_biz_status` | `purchases(business_id, payment_status)` | Unpaid/partial purchase filter |
| `0006` | `idx_purchase_items_purchase` | `purchase_items(purchase_id, business_id)` | `PurchasesClient` modal line items |
| `0006` | `idx_customers_biz_name` | `customers(business_id, name)` | `CustomersPage` sort |
| `0006` | `idx_customers_biz_phone` | `customers(business_id, phone)` | `WHERE phone IS NOT NULL` |
| `0006` | `idx_customers_biz_gstin` | `customers(business_id, gstin)` | `WHERE gstin IS NOT NULL` |

*(Commit `42e13fc` also removed three invalid index statements from initial `0006` that targeted non-existent `business_members` and `project_material_returns` tables and a redundant `project_materials(project_id, business_id)` index.)*

---

### 4.5 PL/pgSQL Functions, Triggers & Moving WAC Mechanics

#### Helper & Lifecycle Functions (`0001_initial_schema.sql`)
- `handle_new_user()` (Trigger function, `SECURITY DEFINER`): On `auth.users` `AFTER INSERT`, inserts `public.profiles(id, full_name)` using `coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name')`.
- `current_business_id()` (`SQL STABLE SECURITY DEFINER`): Returns `business_id` from `profiles` where `id = auth.uid() AND is_active = true`.
- `current_user_role()` (`SQL STABLE SECURITY DEFINER`): Returns `role` from `profiles` where `id = auth.uid() AND is_active = true`.
- `is_business_admin()` (`SQL STABLE SECURITY DEFINER`): Returns `coalesce(current_user_role() IN ('owner', 'manager'), false)`.
- `capture_product_price_changes()` (Trigger function, `SECURITY DEFINER`): Attached as `BEFORE UPDATE OF cost_price, selling_price ON public.products`. Automatically inserts `'cost'` and/or `'selling'` rows into `price_history` whenever `NEW.* IS DISTINCT FROM OLD.*`, and stamps `new.updated_at := now()`.

#### Transactional RPCs (`0001`–`0007`, all `SECURITY DEFINER SET search_path = public`, granted to `authenticated` only)
1. **`create_business(p_name, p_phone, p_email)` (`0001`):** Ensures `auth.uid() IS NOT NULL`, validates user doesn't already belong to a business, inserts into `businesses` with `owner_user_id = auth.uid()`, and updates `profiles` (`business_id`, `role = 'owner'`).
2. **`purchase_stock(p_supplier_id, p_purchase_number, p_purchase_date, p_notes, p_items, p_discount_amount, p_tax_amount, p_other_charges, p_payment_status)` (`0003`; 5-arg overload from `0002` dropped in `0007`):**
   - Checks `is_business_admin()`, rejects duplicate `purchase_number` per business, inserts `purchases` header.
   - For each JSON item: locks active product row with `SELECT current_stock, cost_price ... FOR UPDATE`, inserts `purchase_items`, computes **Moving Weighted Average Cost (WAC)**:
     $$\text{New WAC} = \begin{cases} \text{unit\_cost} & \text{if } \text{cur\_stock} \le 0 \\ \text{round}\!\left(\dfrac{(\text{cur\_stock} \times \text{cur\_cost}) + (\text{qty} \times \text{unit\_cost})}{\text{cur\_stock} + \text{qty}},\, 2\right) & \text{otherwise} \end{cases}$$
   - Increments `current_stock`, updates `cost_price = v_new_wac` (firing `products_capture_price_changes` trigger), sets `latest_purchase_price = v_unit_cost`, inserts `'purchase'` into `stock_transactions`, updates `purchases` grand total (`subtotal - discount + tax + other_charges`), and writes `audit_logs`.
3. **`adjust_stock(p_product_id, p_quantity, p_direction, p_notes)` (`0002`):** Requires `is_business_admin()`, locks product `FOR UPDATE`, adds or subtracts `current_stock` (checking `current_stock >= p_quantity` on `'out'`), inserts `'adjustment_in'`/`'adjustment_out'` into `stock_transactions`, and logs to `audit_logs`.
4. **`upsert_product(p_id, ..., p_opening_stock, p_opening_cost)` (`0003`; 10-arg overload from `0002` dropped in `0007`):** Requires `is_business_admin()`, validates category ownership. On create (`p_id IS NULL`): sets initial `current_stock`, `cost_price`, `latest_purchase_price`, logs `'opening'` in `stock_transactions` if `v_initial_stock > 0`, and seeds `price_history`. On update: updates metadata/selling price without touching `current_stock` or `cost_price`.
5. **`soft_delete_product(p_product_id)` (`0005`):** Updated from `0002` (`owner`-only + checked only `stock_transactions`) to allow `is_business_admin()` and check 4 tables (`stock_transactions`, `purchase_items`, `project_materials`, `stock_reservations`). Archives (`is_active = false`) if history exists; otherwise deletes `price_history` and hard-deletes `products`.
6. **`issue_project_material(p_project_id, p_product_id, p_quantity, p_notes)` (`0001`):** Validates project belongs to business, locks product `FOR UPDATE`, atomically decrements `current_stock` (`WHERE current_stock >= p_quantity`) and `reserved_stock`, inserts `'issue'` in `stock_transactions`, upserts `project_materials` (`ON CONFLICT (project_id, product_id) DO UPDATE`), and logs to `audit_logs`.
7. **`return_project_material(p_project_id, p_product_id, p_quantity, p_notes)` (`0004`):** Locks `project_materials` row `FOR UPDATE`, validates `p_quantity <= (quantity_issued - quantity_returned)`, locks `products` `FOR UPDATE`, increments `products.current_stock`, increments `project_materials.quantity_returned`, inserts `'return'` in `stock_transactions`, and logs to `audit_logs`.
8. **`upsert_category` (`0002`), `upsert_supplier` (`0002`), `upsert_customer` (`0004`), `upsert_project` (`0004`):** All require `is_business_admin()` and enforce tenant scoping (`business_id = current_business_id()`).

---

### 4.6 Row Level Security (RLS) Policies (`0001_initial_schema.sql`)

RLS is enabled on **all 17 tables**:
- **`businesses`**:
  - `SELECT` (`authenticated`): `id = public.current_business_id()`
  - `UPDATE` (`authenticated`): `id = public.current_business_id() AND owner_user_id = auth.uid()`
- **`profiles`**:
  - `SELECT` (`authenticated`): `id = auth.uid() OR business_id = public.current_business_id()`
  - *No `INSERT`, `UPDATE`, or `DELETE` policy exists for clients*—preventing privilege escalation (only `handle_new_user()` and `create_business()` modify `profiles`).
- **Remaining 15 tenant tables** (`categories`, `suppliers`, `products`, `price_history`, `customers`, `projects`, `purchases`, `purchase_items`, `stock_reservations`, `stock_transactions`, `project_materials`, `invoices`, `invoice_items`, `payments`, `audit_logs`):
  - `SELECT`: `business_id = public.current_business_id()` (all active members).
  - `INSERT`: `WITH CHECK (business_id = public.current_business_id() AND public.is_business_admin())`.
  - `UPDATE`: `USING` and `WITH CHECK` require `business_id = public.current_business_id() AND public.is_business_admin()`.
  - `DELETE`: `USING (business_id = public.current_business_id() AND public.current_user_role() = 'owner')`.

---

### 4.7 Data Consistency & Potential Database Bottlenecks

- **Consistency Mechanisms:** `FOR UPDATE` row locks prevent concurrent double-spend on `issue_project_material`, `adjust_stock`, and `return_project_material`; `CHECK(current_stock >= 0)` acts as a final database safety net; `BEFORE UPDATE` trigger guarantees `price_history` cannot be skipped by any update path; composite FKs `(id, business_id)` block cross-tenant corruption; `0007` eliminates PostgREST RPC overload ambiguity.
- **Potential Bottlenecks:**
  1. **Unbounded SSR fetches on growing catalogues:** `app/dashboard/page.tsx` uses `.limit(1000)` and aggregates stock valuation and invoice totals in Node.js memory rather than SQL `SUM()`. `InventoryPage` (`products`), `ProjectsPage`, `CustomersPage`, and `SmartImportPage` load entire tenant tables without server-side pagination (mitigated in UI via `INITIAL_PAGE_SIZE = 50` in `ProductListClient.tsx`).
  2. **Per-query `current_business_id()` evaluation:** While `current_business_id()` is marked `STABLE`, omitting explicit `.eq('business_id', businessId)` in a few queries (`CategoriesPage`, `SuppliersPage`, `StockLedger`, `PurchasesClient`) relies solely on RLS injection. Adding explicit `.eq('business_id', ...)` ensures optimal composite index matching.
  3. **Smart Import chunk concurrency (`CONCURRENCY_CHUNK_SIZE = 6`):** Parallel `upsert_product` calls during large imports create 6 concurrent PostgREST/Postgres connections per chunk; in `mode === 'purchase'`, if two rows in the same batch target the same `product_id`, they execute sequentially inside `purchase_stock`, though `upsert_product` updates could contend if duplicated.

---

### 4.8 Real Application Queries & Corresponding SQL

Below are actual Supabase JS queries extracted from `app/` and `components/`, paired with the PostgreSQL operations they execute:

1. **Dashboard Parallel KPI Fetch (`app/dashboard/page.tsx`):**
   ```ts
   const [{ data: products }, { data: projects }, { data: invoices }] = await Promise.all([
     supabase.from("products").select("id,name,current_stock,minimum_stock,unit,cost_price")
       .eq("business_id", businessId).eq("is_active", true).limit(1000),
     supabase.from("projects").select("id,status").eq("business_id", businessId).limit(1000),
     supabase.from("invoices").select("id,total_amount,amount_paid,payment_status,created_at")
       .eq("business_id", businessId).limit(1000),
   ]);
   ```
   *Hits `idx_products_active_biz_name`, `projects_business_status_idx`, and `invoices_business_date_idx`.*

2. **Inventory Catalogue + Category Join (`app/dashboard/inventory/page.tsx`):**
   ```ts
   supabase
     .from("products")
     .select("id,name,sku,unit,current_stock,reserved_stock,minimum_stock,cost_price,selling_price,latest_purchase_price,is_active,category_id,categories(name)")
     .eq("is_active", true)
     .eq("business_id", businessId)
     .order("name");
   ```

3. **Paginated Stock Ledger (`components/inventory/StockLedger.tsx`):**
   ```ts
   const { data, error: err, count } = await supabase
     .from("stock_transactions")
     .select("*", { count: "exact" })
     .eq("product_id", productId)
     .order("created_at", { ascending: false })
     .range(from, to);
   ```
   *Uses `stock_transactions_product_idx(business_id, product_id, created_at desc)` via RLS `business_id` predicate.*

4. **Price History Lookup (`components/inventory/PriceHistoryTable.tsx`):**
   ```ts
   supabase.from("price_history").select("*")
     .eq("product_id", productId).eq("business_id", businessId)
     .order("effective_at", { ascending: false });
   ```
   *Directly matches `idx_price_history_prod_effective(product_id, business_id, effective_at desc)`.*

5. **Atomic Multi-Line Purchase with Moving WAC (`components/inventory/PurchaseFormClient.tsx`):**
   ```ts
   await supabase.rpc('purchase_stock', {
     p_supplier_id: supplierId || null,
     p_purchase_number: purchaseNumber.trim(),
     p_purchase_date: purchaseDate || todayStr,
     p_notes: notes.trim() || null,
     p_items, // [{ product_id, quantity, unit_cost }]
     p_discount_amount: numDiscount,
     p_tax_amount: numTax,
     p_other_charges: numOther,
     p_payment_status: paymentStatus,
   });
   ```

6. **Project Material Issue & Return (`components/projects/ProjectDetailClient.tsx`):**
   ```ts
   await supabase.rpc('issue_project_material', {
     p_project_id: project.id, p_product_id: selectedProductId, p_quantity: qty, p_notes: issueNotes.trim() || null,
   });
   await supabase.rpc('return_project_material', {
     p_project_id: project.id, p_product_id: returnMaterial.product_id, p_quantity: qty, p_notes: returnNotes.trim() || null,
   });
   ```

---

## Section 5: Authentication, Authorization & Security Architecture

### 5.1 Authentication Flows Implemented

1. **Email/Password Sign Up & Verification (`app/login/page.tsx`):**
   - Calls `supabase.auth.signUp({ email, password, options: { data: { full_name }, emailRedirectTo: "${window.location.origin}/auth/callback" } })`.
   - When email confirmation is enabled in Supabase, `data.session` is `null` and UI transitions to `"verify-sent"` mode, allowing `supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo } })`.
   - Clicking the confirmation email hits `GET /auth/callback?code=...`, which exchanges the PKCE code for session cookies.
2. **Email/Password Sign In (`app/login/page.tsx`):**
   - Calls `supabase.auth.signInWithPassword({ email, password })`. Maps `"invalid login credentials"` and `"email not confirmed"` (switching to `"verify-sent"`). On success, calls `router.push("/dashboard"); router.refresh();`.
3. **Password Reset (`app/login/page.tsx` + `app/auth/reset-password/page.tsx`):**
   - `"forgot"` mode calls `supabase.auth.resetPasswordForEmail(email, { redirectTo: "${window.location.origin}/auth/callback?next=/auth/reset-password" })`.
   - Callback validates `safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"` (open-redirect prevention!) and sends the authenticated recovery session to `/auth/reset-password`, which calls `supabase.auth.updateUser({ password })`.
4. **Google OAuth (`app/login/page.tsx` + `app/auth/callback/route.ts`):**
   - **Code Status:** Implemented in `handleGoogleAuth()` calling `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "${window.location.origin}/auth/callback", queryParams: { access_type: "offline", prompt: "consent" } } })`.
   - **External Setup Requirement:** Requires Google Cloud Console OAuth Client ID/Secret configured with Supabase's callback (`https://ikxmitcfglonnhgqwwqy.supabase.co/auth/v1/callback`) and enabled in Supabase Auth → Providers → Google, plus Site URL & Redirect URLs (`https://icon-builders-erp.vercel.app/auth/callback`).
5. **Sign Out:**
   - Client shells (`DashboardShell`, `InventoryShellClient`) call `await supabase.auth.signOut(); router.push("/login"); router.refresh();`.
   - Additionally, `app/auth/signout/route.ts` provides a server-side `POST /auth/signout` handler calling `supabase.auth.signOut()` and redirecting (`302`) to `/login`.

---

### 5.2 Session Management, Cookies, `@supabase/ssr` & `getUser()` vs `getSession()`

- **`createBrowserClient` (`lib/supabase/client.ts`):** Manages browser cookies automatically, handles PKCE code verifier cookies during OAuth/signup, and attaches the current session JWT to PostgREST/Realtime requests.
- **`createServerClient` (`lib/supabase/server.ts`):** Reads cookies from `await cookies()` and wraps `cookieStore.set()` in `try/catch` because Next.js Server Components cannot write `Set-Cookie` headers.
- **Edge Middleware Refresh (`middleware.ts`):** Runs on all non-static routes (`matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"]`). Calls `supabase.auth.getUser()`, mutating both `request.cookies` (so downstream Server Components see fresh tokens in the same request) and `response.cookies` (so the browser stores rotated tokens).
- **Access Tokens vs. Refresh Tokens & Why `getUser()` over `getSession()`:**
  - Supabase issues a short-lived **JWT access token** and a long-lived **refresh token** stored in chunked `sb-<ref>-auth-token` cookies.
  - `getSession()` only parses the local cookie/JWT without verifying with Supabase Auth—meaning a revoked user, disabled session, or tampered client cookie could pass `getSession()`. Throughout `middleware.ts`, Server Components, and API Route Handlers, this codebase consistently uses **`supabase.auth.getUser()`**, which performs an authenticated check against Supabase GoTrue (`GET /auth/v1/user`) and triggers refresh token rotation when expired.

---

### 5.3 Multi-Layer Route Protection & Defense-in-Depth

1. **Layer 1 — Edge Middleware (`middleware.ts`):**
   - Blocks unauthenticated `/dashboard*` → redirects to `/login`.
   - Blocks unauthenticated `/auth/reset-password` → redirects to `/login?error=reset_link_expired`.
   - Redirects authenticated users away from `/login` → `/dashboard`.
2. **Layer 2 — Server Component Auth + Business Gate (`app/dashboard/**/page.tsx`, `InventoryShell.tsx`):**
   - Calls `getUser()` (redirects to `/login` if null).
   - Queries `profiles.business_id`; `/dashboard` renders `<BusinessOnboarding />` if null, while sub-routes redirect to `/dashboard`.
3. **Layer 3 — API Route Guards (`extract/route.ts` & `save/route.ts`):**
   - Returns `401` if `!user`, `403` if `!profile?.business_id`, and `403` if `profile.role !== 'owner' && profile.role !== 'manager'`.
4. **Layer 4 — PostgreSQL RLS & `SECURITY DEFINER` RPC Checks:**
   - Every table enforces `business_id = current_business_id()`. Admin writes enforce `is_business_admin()` and `owner` deletes enforce `current_user_role() = 'owner'`.
5. **Environment Variable Security:**
   - Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are exposed to the browser (designed to be public alongside RLS).
   - `GEMINI_API_KEY` / `GOOGLE_GEMINI_API_KEY` / `GOOGLE_API_KEY` are read strictly inside `app/api/inventory/import/extract/route.ts` (server-side Node.js only).
   - **`SUPABASE_SERVICE_ROLE_KEY` is completely absent** from the codebase—eliminating the risk of accidental RLS bypass anywhere in Next.js.

---

### 5.4 Observed Security Risks, Code Gaps & Mitigations

Code inspection surfaced **7 concrete security/integrity gaps** grounded in the actual files:

1. **`issue_project_material` (`0001`) and `return_project_material` (`0004`) lack `is_business_admin()` checks:**
   - *Evidence:* Unlike `purchase_stock`, `adjust_stock`, `upsert_*`, and `soft_delete_product`, neither `issue_project_material` nor `return_project_material` calls `if not public.is_business_admin() then raise exception ...`. While `ProjectDetailClient.tsx` hides the Issue/Return buttons for `employee`/`accountant`, any authenticated member of that business could call those RPCs directly via browser DevTools/PostgREST.
   - *Mitigation:* Add `if not public.is_business_admin() then raise exception ...` (or explicitly document if site `employee` role is intended to issue/return).
2. **Categories & Suppliers UI shows Edit/Delete buttons to all roles & `productCounts` misses archived products (`CategoriesClient.tsx`, `SuppliersClient.tsx`):**
   - *Evidence:* Both components accept `userRole` in `Props` but never check it to hide Edit/Delete buttons, and execute `.delete()` directly against PostgREST (which fails at RLS for non-owners). Furthermore, `CategoriesPage` only counts `is_active = true` products, so a category linked only to an archived (`is_active = false`) product shows count `0` in UI and throws PostgreSQL FK error `23503` on delete (handled gracefully in `c4bf77a`).
   - *Mitigation:* Gate action buttons on `userRole === 'owner'` / `'manager'` and count all products regardless of `is_active`.
3. **Smart Import partial-commit & `purchase` update error-swallowing bugs (`app/api/inventory/import/save/route.ts`):**
   - *Evidence:*
     - Rows are processed in parallel chunks (`CONCURRENCY_CHUNK_SIZE = 6`) via independent HTTP RPC calls; if row #4 fails, rows #1–#3 remain committed (not wrapped in one outer DB transaction).
     - In `mode === 'opening_stock'` (`isUpdate` branch, line 186), `upsert_product` is passed `p_cost_price`, but `0003`'s `upsert_product` `UPDATE` branch intentionally ignores `p_cost_price`.
     - In `mode === 'purchase'` (`isUpdate` branch, lines 226–237), `await supabase.rpc('upsert_product', ...)` **does not destructure or check `error`** before incrementing `updatedCount++` and pushing to `purchaseLineItems` (unlike `catalogue` and `opening_stock` modes).
   - *Mitigation:* Check `{ error: updErr }` on line 226 and consider a single batch PostgreSQL RPC if all-or-nothing import atomicity is required.
4. **Missing explicit `.eq('business_id', ...)` filter on 4 queries:**
   - *Evidence:* `app/dashboard/inventory/categories/page.tsx` (`categories`, `products`), `app/dashboard/inventory/suppliers/page.tsx` (`suppliers`), `components/inventory/StockLedger.tsx` (`stock_transactions`), and `components/inventory/PurchasesClient.tsx` (`purchase_items`) rely solely on RLS without an explicit `.eq('business_id', ...)`. While RLS still isolates tenants safely, explicit filters improve composite index selectivity.
5. **`middleware.ts` does not short-circuit `/api/*` requests:**
   - *Evidence:* `middleware.ts` redirects unauthenticated `/dashboard*` requests, leaving `/api/inventory/import/*` to perform their own `getUser()` + `profile` checks (which they do correctly, returning `401`/`403` JSON instead of HTML redirects). This is intentional for APIs, provided every future `/api/*` route enforces `getUser()`.
6. **No rate limiting on `/api/inventory/import/extract` or payload size cap on `/api/inventory/import/save`:**
   - *Evidence:* `extract/route.ts` enforces a 15 MB file size limit (`MAX_FILE_SIZE`) and `owner`/`manager` role check, but has no per-user/IP rate limiter to prevent Gemini API quota exhaustion by an authorized manager/owner. `save/route.ts` does not cap `items.length`.
7. **Privilege mismatch between `soft_delete_product` RPC (`0005`) and `products` `DELETE` RLS (`0001`):**
   - *Evidence:* `0005` relaxed `soft_delete_product` from `owner`-only (`0002`) to `is_business_admin()` (`owner` or `manager`), while `0001` RLS `DELETE` on `products` still requires `owner`. This works only because `soft_delete_product` is `SECURITY DEFINER`, meaning managers can hard-delete zero-history products via RPC even though RLS blocks direct `.delete()`.

---

### 5.5 Unauthorized, Cross-Tenant & Low-Privilege Access Traces

| Attempted Action | Trace Through System Layers | Final Outcome |
| :--- | :--- | :--- |
| **1. Unauthenticated `GET /dashboard/inventory`** | `middleware.ts` intercepts → `supabase.auth.getUser()` returns `null` → `pathname.startsWith("/dashboard")` matches → `NextResponse.redirect("/login")`. Even if middleware were bypassed, `InventoryShell` and `InventoryPage` both run `getUser()` and `redirect("/login")`. | **HTTP 307 Redirect to `/login`** |
| **2. Unauthenticated `POST /api/inventory/import/extract`** | `middleware.ts` passes `/api/*` through → `extract/route.ts` calls `supabase.auth.getUser()` → `!user` → returns `NextResponse.json({ error: 'Unauthorized. Please log in.' }, { status: 401 })` before reading `req.formData()`. | **HTTP 401 JSON** |
| **3. Cross-Tenant Read (Business A user queries Business B `product_id` via PostgREST)** | Direct `supabase.from('products').select('*').eq('id', bizB_id)` → PostgREST sets `auth.uid()` from User A's JWT → RLS `"members read products"` evaluates `business_id = current_business_id()` (which returns Business A's UUID) → 0 rows match. On `/dashboard/inventory/[bizB_id]`, `.eq("business_id", businessId)` + RLS return `null` → `notFound()`. | **Empty array `[]` / HTTP 404** |
| **4. Low-Privilege (`employee`) calls `purchase_stock` RPC** | `supabase.rpc('purchase_stock', ...)` executes inside Postgres → `current_business_id()` succeeds, then `if not public.is_business_admin()` evaluates `false` → `RAISE EXCEPTION 'Only managers and owners can record purchases'` → transaction rolls back cleanly. | **PostgreSQL P0001 Error** |

---

## Section 6: Historical Issues, Production Debugging & Engineering Lessons

This section documents all **9 production/engineering issues** from project history plus complementary bug fixes verified in git commits.

### 6.1 Issue 1: Migrating Supabase from Japan (`ap-northeast-1`) to Mumbai (`ap-south-1`)

- **Context & Root Cause:** The original Supabase project (`Icon Builder Project`, ref `tqmxvbfmwsrbwnbjsigk`, currently `INACTIVE`) was provisioned in **AWS `ap-northeast-1` (Tokyo, Japan)**. For Indian electrical contractors (`INR`, `Asia/Kolkata`), routing every browser query, Realtime socket, and SSR database call to Tokyo added ~100–160 ms of unnecessary intercontinental round-trip latency compared to domestic Mumbai servers.
- **Solution:** Provisioned a new active Supabase project **`inventory-india`** (ref **`ikxmitcfglonnhgqwwqy`**) in **AWS `ap-south-1` (Mumbai)** and applied the full migration chain (`0001` through `0007`) cleanly to the new database, while retiring the Tokyo instance (`INACTIVE`).
- **Interview Takeaway:** Database region selection is a foundational Day-1 architecture decision—moving regions later requires full schema/data migration, Auth provider callback updates, and re-issuing all user sessions.

---

### 6.2 Issue 2: Updating Environment Variables & Reconnecting to the New Database (`NEXT_PUBLIC_*` & `02d9ee1`)

- **Root Cause & Technical Trap:**
  1. In Next.js, **`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are inlined into client JavaScript bundles at `next build` time**, not read dynamically from runtime environment variables by the browser. Updating Vercel env vars alone without triggering a fresh production build leaves browser clients (`lib/supabase/client.ts`) pointing at the old Japan URL (`tqmxvbfmwsrbwnbjsigk`).
  2. Existing browser cookies (`sb-tqmxvbfmwsrbwnbjsigk-auth-token`) do not authenticate against `ikxmitcfglonnhgqwwqy`—users must re-authenticate so `createBrowserClient` writes `sb-ikxmitcfglonnhgqwwqy-auth-token` cookies.
  3. On the AI side, Vercel environments sometimes inject `GOOGLE_GEMINI_API_KEY` instead of `GEMINI_API_KEY`.
- **Solution & Evidence:**
  - Updated `.env.local` (for local dev) and Vercel Project Environment Variables for `icon-builders-erp` to point to `ikxmitcfglonnhgqwwqy.supabase.co`, followed by a clean Vercel redeploy to bake the new `NEXT_PUBLIC_*` constants into the client bundle.
  - Commit **`02d9ee1`** updated `app/api/inventory/import/extract/route.ts` to check `process.env.GEMINI_API_KEY || process.env.GOOGLE_GEMINI_API_KEY || process.env.GOOGLE_API_KEY` so missing/mismatched key names wouldn't silently trigger the heuristic fallback.

---

### 6.3 Issue 3: Vercel Deployment & Production Configuration (`icon-builders-erp`, `81ac85a`)

- **Context & Configuration:** Deployed to **`https://icon-builders-erp.vercel.app`** under Vercel project `icon-builders-erp` (`.vercel/project.json`: `projectId: prj_nlrjBuoVWpypNsUkw05oebGgWvbQ`).
- **Key Production Requirements:**
  1. **Supabase Auth URL Configuration:** Production Site URL and Redirect URL (`https://icon-builders-erp.vercel.app/auth/callback`) had to be registered in `inventory-india` (`ikxmitcfglonnhgqwwqy`), alongside Google Cloud OAuth authorized redirect URI (`https://ikxmitcfglonnhgqwwqy.supabase.co/auth/v1/callback`).
  2. **Next.js Production Config (`next.config.ts`):** Disabled `X-Powered-By`, enabled `compress: true`, and optimized `lucide-react` imports (`4ff1fb6`).
  3. **AI Model Availability (`81ac85a`):** Updated `extract/route.ts` from `'gemini-2.5-flash'` to `'gemini-3.5-flash-lite'` for faster production invoice OCR extraction.

---

### 6.4 Issue 4: Server-Side Node.js Functions Executing in Virginia (`IAD`) Instead of Mumbai (`BOM`)

- **Root Cause:** Even after migrating Supabase from Tokyo to Mumbai (`ap-south-1`), Vercel's default Serverless Function region for projects without an explicit `regions` override is **`iad1` (Washington D.C., US East)**.
- **Impact:** An Indian contractor's request traveled:
  $$\text{India User} \rightarrow \text{Vercel Edge (BOM)} \rightarrow \text{Node.js SSR Function (IAD, US East)} \xrightarrow{\text{Across Atlantic/Middle East}} \text{Supabase (ap-south-1, Mumbai)} \rightarrow \text{Back to IAD} \rightarrow \text{India User}$$
  Even though the database was in Mumbai, the server-side `createServerClient` calls executed 12,500+ km away in Virginia!

---

### 6.5 Issue 5: Vercel Edge Functions vs. Node.js Serverless Functions

- **How They Differ in This Codebase:**
  - **Edge Middleware (`middleware.ts`):** Runs automatically on Vercel's **Edge PoP closest to the user** (in this case, **`BOM` / Mumbai**). Uses Web Standard APIs (`NextRequest`/`NextResponse`), starts in milliseconds, and executes `supabase.auth.getUser()` directly from Mumbai to `ap-south-1`.
  - **Node.js Serverless Functions (SSR Pages + `/api/inventory/import/*`):** Run on the **Node.js runtime** (required for `Buffer`, full `next/headers` dynamic SSR, and `@google/genai` SDK). Unlike Edge Middleware, Node.js functions execute in a **single configured region** (defaulting to `iad1` unless overridden).
- **Interview Lesson:** Never assume Edge Middleware region == Serverless SSR/API region. Moving auth checks to Edge doesn't fix SSR latency if your Node.js Server Components still run on the opposite side of the planet from PostgreSQL.

---

### 6.6 Issue 6: Configuring the Vercel Function Region to `bom1` (Mumbai) (`eb5abb5`)

- **Solution:** Commit **`eb5abb5`** (`perf(vercel): pin serverless function region to bom1 (Mumbai)`) added `vercel.json` at the repository root:
  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "regions": ["bom1"]
  }
  ```
- **Result:** Co-located Next.js SSR pages (`app/dashboard/**`) and API routes (`/api/inventory/import/*`) inside **`bom1` (Mumbai)** alongside Supabase **`ap-south-1` (Mumbai)**, reducing Vercel-to-Supabase round-trips from ~200+ ms transoceanic hops to single-digit milliseconds within Mumbai.

---

### 6.7 Issue 7: Diagnosing High Latency Using Supabase Logs

- **Observed Production Telemetry (Pre-`eb5abb5`):**
  Supabase API/Auth logs for `inventory-india` (`ikxmitcfglonnhgqwwqy`) revealed a stark split across client origins:
  - **41 Node-based `createServerClient` requests** (from SSR pages & API routes) showed **`IAD` (Virginia)** as the connecting origin with **589 ms average** and **848 ms P95** latency.
  - **20 Edge Function requests** (from `middleware.ts`) showed **`BOM` (Mumbai)** as the connecting origin with dramatically lower latency.
- **Diagnostic Breakthrough:** Comparing the `User-Agent`/runtime and POP region codes (`IAD` vs `BOM`) inside Supabase logs proved that the database itself was already in Mumbai (`ap-south-1`) and fast—the 589 ms avg / 848 ms P95 bottleneck was entirely caused by Node.js SSR functions running in `iad1` rather than `bom1`.

---

### 6.8 Issue 8: Origin Latency vs. Upstream Service Time (+ `0006` & `4ff1fb6` Synergy)

- **Origin Latency vs. Upstream Service Time Explained:**
  - **Upstream Service Time (Postgres / GoTrue execution):** Time spent inside Supabase verifying a JWT or executing SQL (`SELECT ... FROM products`). With `0006` partial indexes (`idx_products_active_biz_name`, `idx_profiles_business`) and `4ff1fb6` `Promise.all` parallelization + in-memory low-stock computation, actual SQL execution takes only a few milliseconds.
  - **Origin Latency (Network RTT + TLS + Sequential Hops):** The physical speed-of-light round-trip between the caller (`IAD` Virginia) and Supabase (`ap-south-1` Mumbai) is ~190–220 ms per TCP/TLS/HTTP round-trip. Because a single SSR page load performs sequential hops (`getUser()` → `profiles` lookup → `Promise.all` data queries, plus TLS handshakes on cold starts), **3 sequential round-trips across 12,500 km = ~600 ms**—matching the observed **589 ms avg / 848 ms P95**!
- **Combined Optimization:**
  1. `4ff1fb6` + `42e13fc` (`0006`) minimized **upstream service time** and cut unnecessary query round-trips (eliminating the redundant 3rd low-stock DB query on `/dashboard/inventory`).
  2. `eb5abb5` (`vercel.json` `"regions": ["bom1"]`) collapsed **network origin latency** from intercontinental (`IAD` → `BOM`) to intra-city (`bom1` → `ap-south-1`).

---

### 6.9 Issue 9: Mobile Navigation Drawer Covering the Application Screen (`f0e3fc4`)

- **Root Cause (`app/globals.css`, `DashboardShell`, `InventoryShellClient` pre-`f0e3fc4`):**
  1. The legacy responsive CSS used `@media(max-width:760px)`—leaving tablets (`761px`–`1023px`) stuck with a fixed `250px` sidebar squeezing the main content area.
  2. On mobile (`<= 760px`), `.sidebar` only had `transform: translateX(-100%)` with `z-index: 5` and **no `visibility: hidden`**, **no backdrop overlay**, **no close (`X`) button inside the drawer**, **no body scroll lock**, **no Escape or swipe-to-close**, and **no auto-close on link click**. When opened, the sidebar sat over the left side of the screen (obscuring the topbar hamburger toggle and content) with no intuitive way for mobile users to dismiss it.
- **Solution (`f0e3fc4`):**
  - Created `components/use-drawer.ts` (`useSidebarDrawer`) implementing `open`/`close`/`toggle`, `Escape` key listener, `document.body.style.overflow = "hidden"` scroll lock, and left-swipe (`> 50px`) touch dismissal.
  - Updated `DashboardShell` and `InventoryShellClient`: added `.sidebar-backdrop` (`onClick={drawer.close}`), added `.sidebar-close` (`<X size={18} />`) inside `.sidebar-brand`, called `drawer.close()` on every nav item/settings/help/signout click, and added ARIA attributes (`aria-expanded`, `aria-controls="app-sidebar"`).
  - Updated `app/globals.css`: added `html, body { overflow-x: hidden; }`, `.main-area { min-width: 0; }`, `@media (max-width: 1023px)` (`width: 280px; visibility: hidden; z-index: 50`), and `@media (max-width: 767px)` (`width: min(80vw, 320px)` so the drawer leaves a visible clickable backdrop strip rather than swallowing 100% of small viewports, plus responsive stacking for forms, tables, and tab bars).

---

### 6.10 Complementary Engineering Fixes Worth Highlighting in Interviews

1. **`price_history` Foreign Key Violation on Product Delete (`6cc0d2e` / `0005`):** Even newly created test products with zero stock transactions automatically received `'Initial price'` rows in `price_history`. Calling `soft_delete_product` (`0002`) attempted a hard `DELETE FROM products`, which failed because `price_history.product_id` lacked `ON DELETE CASCADE`. Migration `0005` altered the FK to `ON DELETE CASCADE` and expanded `soft_delete_product` to check 4 transactional tables (`stock_transactions`, `purchase_items`, `project_materials`, `stock_reservations`) before deciding to archive vs. hard-delete.
2. **PostgreSQL RPC Overload Ambiguity & Realtime `DELETE` Sync (`c4bf77a` / `0007`):** Migration `0003` created 12-arg `upsert_product` and 9-arg `purchase_stock` via `CREATE OR REPLACE FUNCTION`, which in PostgreSQL creates **overloaded functions** alongside `0002`'s 10-arg and 5-arg signatures rather than replacing them—causing PostgREST `PGRST203` ambiguity errors. Migration `0007` explicitly dropped the `0002` signatures. In the same commit (`c4bf77a`), `ProjectsListClient` & `ProjectDetailClient` gained `useEffect` prop syncing for `router.refresh()`, `RealtimeLowStockBanner` added `DELETE` and `is_active === false` handling, and `/api/inventory/import/extract` gained the `owner`/`manager` role guard.
