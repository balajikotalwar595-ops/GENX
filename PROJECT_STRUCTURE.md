# NEXTCIV — Project Structure

NEXTCIV is a Next.js App Router + TypeScript + Tailwind CSS v4 frontend for the **Community Impact Intelligence Platform**, organized for independent Citizen and Officer Portal development and future full-stack backend integration.

---

## Top-Level Layout

```text
NEXTCIV/
├── AGENTS.md                 # Framework-specific Next.js 16 guidance for coding agents
├── PROJECT_STRUCTURE.md      # Architecture & directory ownership guide (this file)
├── README.md                 # Repository entry README
├── package.json              # Scripts and dependencies
├── package-lock.json         # Deterministic dependency lockfile
├── postcss.config.json       # PostCSS configuration (@tailwindcss/postcss)
├── tsconfig.json             # TypeScript config (strict: true, @/* -> ./src/*)
├── public/                   # Reserved for static public assets (images, icons, manifest) when added
└── src/
    ├── app/                  # Next.js App Router pages, layouts, global CSS, and future api/ routes
    ├── backend/              # Future server-side backend modules (placeholders only right now)
    ├── components/           # Modular React UI components split by domain and reusability
    ├── data/                 # Static prototype/mock datasets (never duplicated in a separate content/ dir)
    ├── fonts/                # Local font assets & next/font/local setup instructions
    ├── i18n/                 # Three-language localization (en, hi, mr)
    ├── lib/                  # Pure frontend utilities (deterministic date, file size, class joining)
    └── types/                # Shared TypeScript domain interfaces and union types
```

---

## 1. Next.js Routing (`src/app/`)

`src/app/` strictly owns App Router special files and URL routes:

- **Global shell & boundaries:** `layout.tsx` (root metadata, pre-paint theme & locale init script, `ThemeProvider`, `LanguageProvider`), `globals.css` (Tailwind v4 `@theme` + Light/Dark semantic tokens), `loading.tsx`, `not-found.tsx`.
- **Citizen Portal routes:**
  - `/` (`page.tsx`) — Citizen Dashboard
  - `/complaints` — Searchable & filterable grievance list
  - `/complaints/new` — Multi-section complaint submission preview form (with opt-in browser geolocation)
  - `/complaints/[id]` — Individual grievance details & timeline
  - `/track` — Ticket ID lookup & status timeline
  - `/notifications` — Sample notification inbox
  - `/profile` — Personal Information prototype section
  - `/settings` — Appearance (`System` / `Light` / `Dark`) and Language (`English` / `हिंदी` / `मराठी`)
- **Officer Portal routes (independent UI prototype):**
  - `/officer` — Officer Operations Dashboard
  - `/officer/grievances` — Filterable grievance queue
  - `/officer/grievances/[id]` — Case details, draft resolution notes, and verification placeholder
- **Future API Route Handlers (`src/app/api/`):**
  - All HTTP endpoints will be added under `src/app/api/**/route.ts`.
  - Route Handlers must remain thin HTTP adapters that validate input, verify auth/RBAC, and delegate business logic to reusable server-side services in `src/backend/`.

---

## 2. UI Component Organization (`src/components/`)

| Folder | Responsibility |
|---|---|
| `components/ui/` | Reusable, domain-agnostic primitives (`Button`, `Dialog`, `EmptyState`, `FormField`, `LoadingSkeleton`, `MockDataBanner`, `PageHeader`, `PriorityBadge`, `SearchAndFilters`, `StatusTimeline`, `WorkflowPipeline`, `CurrentLocationInput`, `LocalizedLinkButton`). |
| `components/dashboard/` | Shared layout shell & dashboard widgets (`DashboardShell`, `Sidebar`, `Topbar`, `BrandLogo`, `StatCard`, `StatsGrid`, `StatusBadge`, `WelcomeSection`, `RecentComplaints`, `QuickActions`). |
| `components/citizen/` | Citizen-portal feature views and forms (`ComplaintsExplorer`, `ComplaintDetailView`, `IncidentGroupsPreview`, `LocationPreviewMap`, `LocationMapInner`, `NotificationsClient`, `PersonalInfoSection`, `ProfileFormClient`, `SettingsClient`, `SubmitComplaintForm`, `TrackComplaintClient`, `NotFoundView`). |
| `components/officer/` | Officer-portal shell and case-handling UI (`OfficerShell`, `OfficerDashboardView`, `OfficerGrievancesTable`, `OfficerCaseDetailView`, `ResolutionNotesPanel`). |
| `components/theme/` | `ThemeProvider` (`system` / `light` / `dark` state, OS media listener, `localStorage` persistence) and header `ThemeToggle`. |

**Rule of thumb:** Page files in `src/app/` should remain lightweight Server Components that export `metadata` and compose components from `src/components/` rather than embedding large client-side logic inline.

---

## 3. Content, Mock Data, Fonts & Assets

No separate `content/` directory is needed; static assets and copy are cleanly partitioned by role:

- **Mock datasets (`src/data/`):** `dashboard.ts` and `officer.ts` hold illustrative prototype records until PostgreSQL + Prisma repositories replace them.
- **UI translations (`src/i18n/messages/`):** `en.json`, `hi.json`, `mr.json` store localized interface strings only (ticket IDs and user-submitted text are never auto-translated).
- **Self-hosted fonts (`src/fonts/`):** Reserved for `.woff2` font files loaded via `next/font/local` (see [src/fonts/README.md](src/fonts/README.md)).
- **Public static files (`public/`):** Reserved for static images, favicons, or downloadable files served directly from `/`.

---

## 4. Internationalization (`src/i18n/`)

- `src/i18n/config.ts` — Defines supported locales (`en`, `hi`, `mr`), default fallback (`en`), storage key (`nextciv-locale`), and TypeScript `satisfies Messages` key-parity checks across `en.json`, `hi.json`, and `mr.json`.
- `src/i18n/provider.tsx` — Client `LanguageProvider` and `useI18n()` hook (`t`, `tStatus`, `tPriority`, `tCategory`), synced synchronously before paint via `useLayoutEffect` + the pre-paint `<head>` script in `src/app/layout.tsx`.

---

## 5. Shared Utilities & Types (`src/lib/`, `src/types/`)

- `src/lib/format.ts` — Deterministic date formatting (`formatDate` across `en`/`hi`/`mr`), `formatFileSize`, and `cn`.
- `src/types/dashboard.ts` & `src/types/officer.ts` — Shared TypeScript interfaces and status/priority/category unions.

---

## 6. Future Backend Organization (`src/backend/`)

`src/backend/` contains organizational placeholder directories (see [src/backend/README.md](src/backend/README.md)):

- `src/backend/auth/` — Firebase Admin token/session verification & RBAC guards.
- `src/backend/database/` — Prisma Client singleton, PostgreSQL pooling, and future `pgvector` support.
- `src/backend/repositories/` — Prisma persistence queries.
- `src/backend/services/` — Domain workflows, state transitions, incident grouping, and server-side AI orchestration.
- `src/backend/validators/` — Zod schemas and response DTO mappers.

API Route Handlers in `src/app/api/` will call into `src/backend/services/` and `src/backend/validators/`, keeping business rules decoupled from HTTP transport and completely isolated from client components.

---

## 7. Path Aliases & Scripts

- **Path alias (`tsconfig.json`):** `@/*` resolves to `./src/*`.
- **Commands:**
  - `npm run dev` — Start local development server
  - `npm run typecheck` — Run TypeScript compiler checks (`tsc --noEmit`)
  - `npm run build` — Build production bundle (`next build`)
  - `npm run start` — Serve production build
