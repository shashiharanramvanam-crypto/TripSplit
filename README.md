# TripSplit

**Collaborative multi-stop group trip planner & deterministic expense settlement platform.**

[![React 19](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express + WebSockets](https://img.shields.io/badge/Express_%2B_WS-Real--Time-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Postgres-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Google Maps Platform](https://img.shields.io/badge/Google_Maps-Places_%26_Routes-4285F4?logo=googlemaps&logoColor=white)](https://developers.google.com/maps)

TripSplit lets a group of travelers build a shared multi-stop itinerary with distinct travel modes between every stop, explore places along the route on an interactive Google Map, track group expenses with automatic late-joiner and early-exit fairness rules, and settle every rupee, dollar, euro, or pound fairly using zero-drift integer math and minimal debt transfers.

It works seamlessly in **two modes**:
- **No-Signup Guest & Demo Mode** — watch the interactive walkthrough, test the pre-loaded **Rajasthan Trip (`RAJ-DEMO`)**, create a quick guest trip, or join any friend's invite link immediately without creating an account.
- **Account Mode with Private Trips** — sign up with email & password to manage all your trips from **My Trips**, create private member-only trips with revocable/rotatable invite links, and claim guest profiles into your account anytime.

---

## Table of Contents

- [Interactive Demo & Walkthroughs](#interactive-demo--walkthroughs)
- [Features](#features)
- [System Architecture](#system-architecture)
- [Deterministic Financial & Fairness Engine](#deterministic-financial--fairness-engine)
- [Privacy, Accounts & Access Control](#privacy-accounts--access-control)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Local Setup & Deployment](#local-setup--deployment)
- [Environment Variables](#environment-variables)
- [Supabase Database & Auth Setup](#supabase-database--auth-setup)
- [API & WebSocket Reference](#api--websocket-reference)
- [Testing & Edge-Case Verification](#testing--edge-case-verification)

---

## Interactive Demo & Walkthroughs

Click **Try Demo** (or **Watch & Try Rajasthan Demo**) on the landing page to preview TripSplit before editing live:

- **Responsive Interactive Walkthrough Videos**:
  - **Desktop (`>= 768px`)**: Plays a crisp 55-second 16:9 HD walkthrough (`/assets/tripsplit-demo-kickoff.mp4`) with an animated pointer cursor, live captions, and 4 clickable chapters (`Create & launch`, `Route & explore`, `Add expenses`, `Balances & settle`).
  - **Mobile (`< 768px`)**: Automatically serves a dedicated 52-second 9:16 portrait walkthrough (`/assets/tripsplit-demo-kickoff-mobile.mp4`) recorded on the real mobile UI (bottom navigation bar, floating `+` action button, and mobile drawers) with synced mobile chapter jumps.
- **Instant Live Handoff (`RAJ-DEMO`)**: Click **Try it live in Rajasthan Demo** (or **Skip video & open live demo directly**) to open the pre-loaded 6-day Rajasthan Trip (`Delhi → Jaipur → Ajmer → Pushkar → Udaipur`) with 4 travelers (`Aman`, `Riya`, `Karan`, and Day-4 late joiner `Neha`).
- **Role Switcher & Reset**: Switch traveler perspectives (`Aman`, `Riya`, `Karan`, `Neha`) in one click, replay the walkthrough anytime via **Watch guide**, or restore clean demo data via **Reset demo**.

---

## Features

### 1. Multi-Stop Route Planner & Interactive Google Maps
- Build routes with an **Origin**, **Final Destination**, and unlimited **Intermediate Stops** with arrival/departure dates, stay durations, and shared notes.
- **Insert stops directly between any two existing stops**, reorder safely, edit details, or delete stops with automatic leg reconciliation and optimistic concurrency locking (`routeVersion`).
- Set distinct per-leg travel modes between every consecutive stop pair: **Car / Cab**, **Bus**, **Train**, **Flight**, **Bike / Scooter**, and **Walking**.
- **Interactive Google Map (`@vis.gl/react-google-maps`)**: Numbered stop markers, per-mode colored route paths, optional live road-routing via Google Routes API, worldwide Places Autocomplete (`PlaceAutocompleteInput`), and automatic server-side geocoding (`/api/geocode`).
- **Explore Stop Guide Drawer (`/api/explore/places` & `/api/suggestions`)**: Open **Guide** on any stop to browse real nearby **Attractions**, **Local Food**, **Cafes**, and **Stays** (ratings, distance, price levels, search/sort, direct Google Maps links) plus a concise group travel briefing powered by Gemini with automatic curated fallback.

### 2. Deterministic Expense Tracking & Fairness Rules
- Log shared expenses with title, amount, category (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`), date, payer, fixed/upfront toggle, and split mode (**Equal split** or **Exact amounts**).
- **Automatic Late-Joiner & Early-Exit Filtering**: Travelers who joined after an expense date or left before it are automatically excluded from default splits.
- **Auditable Admin Overrides**: Trip Admins can explicitly override eligibility for upfront/shared bookings (e.g., pre-booked hotels), visibly flagged as `Admin Override` in both the ledger and audit drawer.
- **Partial Group Splits**: Include any subset of travelers on an expense without touching non-participants' balances.

### 3. Live Running Balances, Audit Trail & Minimal Debt Settlement
- Real-time running net balance per traveler (**Owed** vs. **Owes**) and **Paid vs. Actual Consumed** comparison bars.
- **Line-by-Line Member Audit Drawer**: Click any traveler to inspect every expense on the trip and see why they were `Included`, `Admin Override`, `Excluded (Joined later)`, `Excluded (Left earlier)`, or `Excluded (Partial group)`.
- **Settlement Dashboard & Analytics (`Recharts`)**:
  - Total trip spend, per-person average, active traveler count, and minimal transfer count.
  - **Category-Wise Breakdown**, **Day-Wise Spending Trend**, and **Paid vs. Actual Consumed** charts.
  - **Minimal Debt Settlement Plan** with before-vs-after transfer count proof and **1-click Copy Summary** for WhatsApp/chat.
  - Trip lifecycle controls (**Close & settle** to lock expenses, or **Reopen trip** as Trip Admin).

### 4. Real-Time Collaboration & Responsive Polish
- **Live WebSocket Sync (`/ws?joinCode=...`)**: Room-scoped broadcasts push route edits, new expenses, member joins, and status changes to all connected clients in real time.
- **Light Mode & Pure-Black (`#000000`) Dark Mode**: Full surface, border, chart, modal, and Google Maps dark-mode styling with persisted preference (`tripsplit_theme`).
- **Mobile-First Navigation**: Dedicated mobile bottom tab bar (`Route`, `Expenses`, `Balances`, `Members`, `Settle`), floating `+ Add expense` button, and full-width bottom-sheet modals.

---

## System Architecture

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                    React 19 + TypeScript + Vite SPA                       │
│  Landing & Walkthrough │ My Trips Dashboard │ Trip Workspace (5 Tabs)     │
│  AuthContext (JWT)     │ ThemeContext       │ Google Maps & Recharts      │
└──────────────────┬─────────────────────────────┬──────────────────────────┘
                   │ REST JSON (/api/*)          │ WebSocket (/ws?joinCode=)
                   ▼                             ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                   Express + ws Server (server.ts)                         │
│  Auth & Session Gate  │ Optimistic Locks (routeVersion) │ Room Broadcaster│
│  Places / Geocode API │ Gemini Suggestions (w/ Fallback)│ Static / Vite   │
├───────────────────────────────────────────────────────────────────────────┤
│               Pure Deterministic Engines (src/lib/)                       │
│  finance/engine.ts (minor-unit splits, eligibility, greedy settlement)    │
│  route/engine.ts   (insert, reorder, delete, leg reconciliation)          │
│  auth/joinParser.ts & explore/helpers.ts                                  │
├───────────────────────────────────────────────────────────────────────────┤
│               Persistence Layer (src/server/repository.ts)                │
│  Supabase Auth + Postgres (supabase/schema.sql + auth_privacy_migration)  │
│  Automatic fallback → Local JSON store (.data/tripsplit-store.json)       │
└───────────────────────────────────────────────────────────────────────────┘
```

---

## Deterministic Financial & Fairness Engine

All arithmetic in `src/lib/finance/engine.ts` runs exclusively on **integer minor units** (paise / cents: `₹100.00 → 10000`) via `toMinor()`. Floating-point currency math is never used, and LLMs are strictly isolated to optional travel tips—never calculations.

1. **Eligibility Filtering (`isMemberEligibleForExpense`)**:
   - Calendar dates (`YYYY-MM-DD`) normalize to end-of-day UTC (`YYYY-MM-DDT23:59:59.999Z`) so a traveler joining on Day `K` is eligible for Day `K` expenses while automatically excluded from Days `1..K-1`.
   - `expenseDate < member.joinedAt` → excluded (`late_joiner`).
   - `member.leftAt !== null && expenseDate > member.leftAt` → excluded (`early_exit`).
   - Trip Admins can explicitly check an excluded member (`isAdminOverride = true`), recorded permanently on the split.

2. **Zero-Drift Equal Splitting (`allocateEqualSplit`)**:
   - Selected participant IDs are deduplicated and sorted lexicographically for deterministic results across clients and servers.
   - Each participant receives `Math.floor(amountMinor / n)`, and the remaining `amountMinor % n` single minor units go to the first `remainder` sorted participants.
   - **Guaranteed Invariant**: `sum(shareMinor) === amountMinor` (e.g., `₹1,000 ÷ 3` → `₹333.34 + ₹333.33 + ₹333.33 = ₹1,000.00`).

3. **Minimal Debt Simplification (`simplifyDebts`)**:
   - Computes each member's net balance (`paidMinor - consumedMinor`).
   - Separates Creditors (`net > 0`) and Debtors (`net < 0`), sorts descending by magnitude (tie-broken by `memberId`), and runs a greedy two-pointer matcher.
   - Eliminates circular debts (`A → B → C → A`) completely and guarantees at most `N - 1` transfers.

### Canonical Demo Math Proof (`RAJ-DEMO`)

| Expense | Date | Paid By | Amount | Eligible Split | Notes |
| :--- | :--- | :--- | ---: | :--- | :--- |
| Jaipur Hotel Booking | Day 1 | Aman | ₹9,000 | Aman, Riya, Karan (₹3,000 each) | Neha auto-excluded (joins Day 4) |
| Jaipur Group Dinner | Day 2 | Riya | ₹2,400 | Aman, Riya, Karan (₹800 each) | Neha auto-excluded (joins Day 4) |
| Pushkar Scooter Rental | Day 4 | Karan | ₹1,200 | Aman, Riya, Karan, Neha (₹300 each) | Neha included on Day 4 |
| Udaipur Boat Ride & Snacks | Day 5 | Aman | ₹1,000 | Aman, Riya, Karan (`₹333.34 / ₹333.33 / ₹333.33`) | Partial group + exact minor-unit rounding |

**Net Balances**: Aman `+₹5,566.67` · Riya `-₹2,033.33` · Karan `-₹3,233.34` · Neha `-₹300.00` (exact zero-sum across `₹13,600.00`).

---

## Privacy, Accounts & Access Control

TripSplit enforces three distinct trip visibility modes on the server (`src/server/auth.ts` & `src/server/privacyMeta.ts`):

| Visibility | Created By | Who Can View Workspace | Invite Link Control | Role Switcher |
| :--- | :--- | :--- | :--- | :--- |
| **`private`** | Signed-in account user | Only verified trip members (via Supabase JWT or signed guest-member cookie/token) | **Revocable & rotatable** (`inviteToken`, pause/resume toggle, regenerate link) | Disabled (strict verified identity) |
| **`guest`** | No-signup user | Anyone with the join code / link | Standard shareable link | Enabled for quick group collaboration |
| **`demo`** | Built-in (`RAJ-DEMO`) | Public evaluator sandbox | Shareable demo code `RAJ-DEMO` | Enabled (`Aman`, `Riya`, `Karan`, `Neha`) + **Reset demo** |

- **No-Signup Friend Joins on Private Trips**: When a friend opens a private invite URL (`/trip/TRP-XXXX?invite=<token>`), TripSplit returns a sanitized **Invite Preview** (trip name, route cities, dates, member count—zero expenses or private notes) until they join either with an account or as a guest (receiving an HMAC-signed per-trip member session token).
- **Claiming a Guest Profile**: A guest who later signs up or signs in can link their existing guest member profile to their account (`POST /api/trips/:tripId/members/:memberId/claim`) so the trip appears in their **My Trips** dashboard.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, `lucide-react`, `recharts`, `motion` |
| **Maps & Places** | Google Maps Platform (`@vis.gl/react-google-maps`, Places Autocomplete, Places Nearby Search, Geocoding, Routes API) |
| **Backend & Real-Time** | Node.js, Express 4, `ws` (WebSocket room broadcasts), `tsx`, `dotenv` |
| **Database & Auth** | Supabase Auth + PostgreSQL (`@supabase/supabase-js`) with automatic local JSON fallback for zero-config runs |
| **AI Travel Briefs** | `@google/genai` (server-side proxy only, optional with curated deterministic fallback) |
| **Testing** | Node.js built-in test runner (`node:test`) via `tsx` |

---

## Project Structure

```text
├── server.ts                         # Express API, WebSocket room hub, Vite dev / static prod server
├── index.html                        # Entry HTML & metadata
├── package.json                      # Scripts & dependencies
├── .env.example                      # Environment variable template
├── public/assets/                    # Desktop (16:9) & mobile (9:16) walkthrough MP4/WebM + posters
├── supabase/
│   ├── schema.sql                    # Core relational schema + atomic PL/pgSQL RPCs
│   └── auth_privacy_migration.sql    # Profiles, trip visibility, revocable invites & RLS policies
└── src/
    ├── App.tsx                       # Routing, Auth/Theme/Toast providers
    ├── types/trip.ts                 # Shared domain types (Trip, Stop, Leg, Expense, Auth, Privacy)
    ├── components/
    │   ├── auth/                     # AuthModal (email/password login & signup)
    │   ├── dashboard/                # MyTripsDashboard (account trip list, filters, create/join)
    │   ├── landing/                  # LandingPage, CreateTripForm, JoinTripForm, DemoKickoffModal
    │   ├── maps/                     # InteractiveRouteMap, PlaceAutocompleteInput
    │   ├── trip/                     # TripWorkspace, RouteTab, ExpensesTab, ExpenseModal,
    │   │                             # BalancesTab, MembersTab, SettlementDashboard, InviteModal,
    │   │                             # RoleSwitcherBar, StopSuggestionsDrawer, MemberJoinGate
    │   └── ui/                       # Modal, Toast, ThemeToggle, StateCards
    ├── lib/
    │   ├── api/                      # Typed API & WebSocket client (tripService, authService)
    │   ├── auth/                     # AuthContext, joinParser
    │   ├── demo/                     # Canonical RAJ-DEMO seed builder
    │   ├── explore/                  # Haversine distance, price formatting, filtering & caching
    │   ├── finance/                  # Pure integer minor-unit splitting & debt simplification engine
    │   ├── maps/                     # Google Maps loader & leg styling helpers
    │   ├── route/                    # Pure multi-stop insert, reorder, delete & leg reconciliation
    │   ├── suggestions/              # Deterministic curated stop travel guides fallback
    │   ├── theme/                    # Light & Pure-Black Dark Mode context
    │   └── __tests__/                # Unit test suites (tripsplit, explore, auth_access)
    └── server/
        ├── auth.ts                   # Supabase Auth verification & HMAC guest member tokens
        ├── explorePlaces.ts          # Google Places Nearby Search proxy + normalization
        ├── geocoder.ts               # Google Geocoding API proxy with cache
        ├── privacyMeta.ts            # Visibility & revocable invite token metadata manager
        ├── repository.ts             # Unified storage adapter (Supabase ↔ local JSON store)
        ├── store.ts                  # Local atomic file-backed store
        └── supabaseStore.ts          # Supabase PostgreSQL store implementation
```

---

## Local Setup & Deployment

### Prerequisites
- **Node.js 20+** and **npm**

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional for Zero-Config Local Run)
```bash
cp .env.example .env
```
TripSplit runs out-of-the-box with **zero external keys** using local JSON storage and deterministic fallbacks. Add Supabase, Google Maps, or Gemini keys in `.env` to unlock cloud persistence, accounts, live maps/places, and AI stop briefings.

### 3. Run in Development (Port `3000`)
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 4. Production Build & Start
```bash
npm run build
npm start
```

### 5. Typecheck & Tests
```bash
npm run lint
npx tsx --test src/lib/__tests__/*.test.ts
```

---

## Environment Variables

| Variable | Required | Scope | Purpose |
| :--- | :---: | :--- | :--- |
| `PORT` | No | Server | HTTP/WebSocket port (defaults to `3000`). |
| `APP_URL` | No | Server | Public app URL used when formatting invite links. |
| `NEXT_PUBLIC_SUPABASE_URL` *(or `SUPABASE_URL`)* | No | Server | Supabase project URL for Postgres storage & user authentication. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(or `SUPABASE_ANON_KEY`)* | No | Server | Supabase anon key for client/server auth flows. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server | Optional Supabase service-role key; enables instant email-confirmed account creation (bypasses free-tier SMTP 2 emails/hour rate limit) and server-side Postgres access. |
| `SESSION_SECRET` | No | Server | Secret used to sign guest member session tokens (auto-generates ephemeral secret if omitted). |
| `VITE_GOOGLE_MAPS_API_KEY` | No | Client & Server | Google Maps Platform key enabling interactive Google Maps, Places Autocomplete, Nearby Explore, Geocoding, and Routes API. |
| `GEMINI_API_KEY` | No | Server | Optional Google Gemini API key for `/api/suggestions` travel briefings (falls back to curated guides if omitted). |

---

## Supabase Database & Auth Setup

To persist trips and user accounts in Supabase PostgreSQL:

1. Create a Supabase project and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and optionally `SUPABASE_SERVICE_ROLE_KEY`) in `.env`.
2. Open the **Supabase SQL Editor** and run both SQL scripts in order:
   - First: `supabase/schema.sql` (creates `trips`, `members`, `stops`, `legs`, `expenses`, `expense_splits`, and atomic PL/pgSQL RPCs).
   - Second: `supabase/auth_privacy_migration.sql` (creates `profiles`, adds `visibility`, `owner_user_id`, `invite_token`, `invite_enabled`, `user_id`, `claimed_at`, and RLS policies).
3. **Auth Email Rate-Limit Tip**: Supabase's built-in email service is limited to 2 emails/hour on free projects. Either disable **Confirm email** under **Authentication → Providers → Email** in your Supabase dashboard, configure custom SMTP, or provide `SUPABASE_SERVICE_ROLE_KEY` so sign-ups complete immediately without waiting on confirmation emails.
4. Verify your live configuration at `GET /api/health` — it reports `storage` (`"supabase"` vs `"local"`), `profilesTableReady`, `tripsPrivacyColumnsReady`, and `membersOwnershipColumnsReady`.

---

## API & WebSocket Reference

### Auth & Accounts
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Create a new user account (email, password, displayName). |
| `POST` | `/api/auth/login` | Sign in with email & password; returns session tokens & user profile. |
| `GET` | `/api/auth/me` | Resolve currently authenticated user profile from `Authorization: Bearer`. |
| `GET` | `/api/my-trips` | List all trips owned by or joined by the authenticated user. |

### Trips, Demo & Invite Privacy
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health status, active storage backend, schema readiness, and integration flags. |
| `POST` | `/api/demo/launch` | Load or reset (`{ reset: true }`) the canonical `RAJ-DEMO` Rajasthan Trip. |
| `POST` | `/api/trips` | Create a `private` (authenticated) or `guest` (no-signup) trip. |
| `GET` | `/api/trips/:joinCode` | Fetch full trip bundle or sanitized `invite_preview` for private invite links (`?invite=<token>`). |
| `PATCH` | `/api/trips/:tripId/status` | Toggle trip status between `active` and `closed` (Trip Admin). |
| `PATCH` | `/api/trips/:tripId/invite` | Pause or re-enable a private trip's invite link (Trip Admin). |
| `POST` | `/api/trips/:tripId/invite/rotate` | Revoke old invite links and issue a fresh invite token (Trip Admin). |

### Members, Route Stops, Legs & Expenses
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/trips/:tripId/members` | Join a trip as a new member (records `joinedAt`; validates private invite token). |
| `POST` | `/api/trips/:tripId/members/:memberId/claim` | Claim an existing guest member profile into the signed-in user's account. |
| `PATCH` | `/api/trips/:tripId/members/:memberId` | Update member role (`admin`/`member`), mark early exit (`leftAt`), or reactivate. |
| `POST` | `/api/trips/:tripId/stops/insert` | Insert a stop between any two stops (checks optimistic `expectedRouteVersion`). |
| `POST` | `/api/trips/:tripId/stops/reorder` | Reorder stops and reconcile surrounding leg travel modes. |
| `PATCH` | `/api/trips/:tripId/stops/:stopId` | Edit stop details, dates, stay duration, coordinates, or notes. |
| `DELETE` | `/api/trips/:tripId/stops/:stopId` | Delete a stop and bridge adjacent legs cleanly. |
| `PATCH` | `/api/trips/:tripId/legs/:legId` | Update travel mode between two consecutive stops. |
| `POST` | `/api/trips/:tripId/expenses` | Create or update an expense + its validated minor-unit splits atomically. |
| `DELETE` | `/api/trips/:tripId/expenses/:expenseId` | Delete an expense and broadcast recalculated balances. |

### Maps, Explore & AI
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/geocode?q=...` | Geocode any city, town, village, or landmark via Google Geocoding API. |
| `GET` | `/api/explore/places` | Search nearby Attractions, Local Food, Cafes, or Stays via Google Places API. |
| `POST` | `/api/suggestions` | Generate stop-specific group travel briefings via Gemini (with curated fallback). |

### Real-Time WebSocket Sync
- Connect to `ws://<host>/ws?joinCode=<JOIN_CODE>` (or `wss://` over HTTPS).
- Server broadcasts `{ type: "connected", activeConnections }` and `{ type: "trip_updated", joinCode, reason }` to all clients in the same trip room whenever any stop, leg, member, expense, or status changes.

---

## Testing & Edge-Case Verification

Run the complete unit test suite (**23 tests across 3 test modules**):

```bash
npx tsx --test src/lib/__tests__/*.test.ts
```

| Test Suite | Coverage |
| :--- | :--- |
| `src/lib/__tests__/tripsplit.test.ts` | Late-joiner exclusion & Admin Override, early-exit exclusion, partial-group splits, payer-in-split zero self-debt, uneven minor-unit rounding (`₹1,000 ÷ 3`), exact & partial circular debt simplification, exact-split sum validation, mid-route stop insertion & reordering, and full end-to-end Rajasthan Trip verification. |
| `src/lib/__tests__/auth_access.test.ts` | Private trip access denials, active invite preview scoping, revoked/paused/rotated invite rejection, cross-trip guest token isolation, private vs. demo admin enforcement, invite URL/code parsing, and HMAC guest session token tamper rejection. |
| `src/lib/__tests__/explore.test.ts` | Currency-aware price level formatting, Haversine distance calculations, deterministic place search/filter/sort, and cache key normalization. |

### Edge-Case Matrix

| Scenario | How TripSplit Handles It |
| :--- | :--- |
| **Traveler joins mid-trip** | `isMemberEligibleForExpense` excludes them from prior expenses automatically unless Trip Admin toggles an auditable override. |
| **Traveler leaves early** | `leftAt` timestamp excludes them from all expenses dated after exit. |
| **Expense split among subset** | Splits apply strictly to selected participant IDs; non-participants receive `0` balance impact. |
| **Payer included in split** | Net balance is `paidMinor - consumedMinor`; the payer never owes themselves. |
| **Uneven division rounding** | Integer minor-unit remainder distribution guarantees `sum(shares) === amountMinor` with zero drift. |
| **Circular debts (`A→B→C→A`)** | Greedy creditor/debtor simplification collapses cycles into `0` transfers (exact cycle) or minimal transfers (≤ `N - 1`). |
| **Concurrent route edits** | Optimistic concurrency via `routeVersion` returns HTTP `409` on stale writes and syncs clients live via WebSockets. |
| **Mid-route stop insertion / reorder** | `insertStopBetween` and `reorderStops` shift `orderIndex`, update `stopType`, and preserve unchanged leg travel modes. |
| **Revoked private invite links** | Pausing or rotating an invite immediately blocks new joins with `INVITE_REVOKED` while existing members retain uninterrupted access. |
