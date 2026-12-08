<div align="center">

# TripSplit

### Collaborative Multi-Stop Group Trip Planner & Deterministic Expense Settlement

Plan shared multi-stop itineraries with distinct travel modes between every stop, explore places on an interactive Google Map, track expenses with automatic late-joiner & early-exit fairness rules, and settle every rupee or dollar fairly with zero-drift integer math.

[![React 19](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2B-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express + WS](https://img.shields.io/badge/Express_%2B_WS-Real--Time-111827?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Auth_%26_Postgres-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Google Maps](https://img.shields.io/badge/Google_Maps-Places_%26_Routes-4285F4?style=for-the-badge&logo=googlemaps&logoColor=white)](https://developers.google.com/maps)
[![Tests](https://img.shields.io/badge/Unit_Tests-23%2F23_Passing-10B981?style=for-the-badge)](#testing--edge-case-verification)

<p>
  <a href="#chosen-vertical">Chosen Vertical</a> •
  <a href="#visual-tour">Visual Tour</a> •
  <a href="#how-the-solution-works">How It Works</a> •
  <a href="#approach--logic">Approach &amp; Logic</a> •
  <a href="#assumptions-made">Assumptions</a> •
  <a href="#interactive-demo--walkthroughs">Demo &amp; Videos</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#reference-documentation">API &amp; Docs</a>
</p>

<br />

<img src="docs/screenshots/02-route-map-light.png" alt="TripSplit Multi-Stop Route Planner and Interactive Google Map" width="100%" />

</div>

---

## Chosen Vertical

**Vertical:** **TravelTech & Collaborative Group FinTech** — *Multi-Stop Group Travel Planning & Fair Expense Settlement*

### The Problem
Real-world group travel—college road trips, multi-city rail & cab circuits, family vacations, and friend getaways—almost always breaks down across disconnected tools:
- **Fragmented itinerary planning**: Routes live in messy chat threads or static docs that break the moment the group adds a mid-trip stop (e.g., adding *Ajmer* between *Jaipur* and *Pushkar*) or mixes travel modes across legs (*Train → Car → Bus*).
- **Unfair & error-prone expense splitting**: Generic split apps assume everyone joins on Day 1, stays until the final day, and splits every bill identically—forcing manual spreadsheet fixes when someone joins on Day 4, leaves early, skips an optional activity, or creates circular `A → B → C → A` debts.
- **Onboarding & privacy friction**: Mandatory sign-ups kill adoption during a live trip, yet open-link tools lack real privacy for personal group budgets.

### Our Focus
**TripSplit** unifies collaborative multi-stop route planning and deterministic group accounting into a single real-time mobile-first workspace, supporting **two seamless operating modes**:

| Mode | Best For | What You Get |
| :--- | :--- | :--- |
| **No-Signup Guest & Demo Mode** | Instant tryout & casual trips | Watch the interactive walkthrough, edit the live **Rajasthan Trip (`RAJ-DEMO`)**, create a quick guest trip, or join any friend's invite link with zero registration. |
| **Account Mode (Private Trips)** | Real trips & personal history | Sign in with email & password to access your **My Trips** dashboard, keep trips private to invited members, pause or rotate revocable invite links, and claim guest profiles anytime. |

---

## Visual Tour

### Light Mode & Pure-Black (`#000000`) Dark Mode

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/02-route-map-light.png" alt="TripSplit Light Mode Route and Google Map" width="100%" />
      <br />
      <sub><strong>Light Mode</strong> — Clean tabular route cards, per-leg travel modes &amp; live Google Map</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/03-route-map-dark.png" alt="TripSplit Pure-Black Dark Mode Route and Google Map" width="100%" />
      <br />
      <sub><strong>Pure-Black Dark Mode</strong> — True <code>#000000</code> surfaces with matching dark map tiles</sub>
    </td>
  </tr>
</table>

### Planning, Exploring, Fair Splitting & Minimal Settlement

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/01-landing-hero.png" alt="TripSplit Landing Page with Live Rajasthan Scenario Preview" width="100%" />
      <br />
      <sub><strong>Zero-Friction Landing</strong> — Live Rajasthan math proof, quick guest trip &amp; account sign-in</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/04-explore-guide.png" alt="Explore Jaipur Drawer with Google Places and Group Travel Brief" width="100%" />
      <br />
      <sub><strong>Stop Explore Guide</strong> — Live Google Places (Attractions, Food, Cafes, Stays) + group tips</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/05-expense-late-joiner.png" alt="Add Shared Expense Modal showing automatic late-joiner filtering and exact minor-unit split" width="100%" />
      <br />
      <sub><strong>Automatic Fairness Rules</strong> — Neha auto-excluded on Day 2 + exact <code>₹533.34 / ₹533.33 / ₹533.33</code> split</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/06-settlement-analytics.png" alt="Settlement Preview and Cost Analytics Dashboard" width="100%" />
      <br />
      <sub><strong>Minimal Settlement &amp; Analytics</strong> — Debt simplification proof, 1-click summary &amp; live charts</sub>
    </td>
  </tr>
</table>

### Mobile-First Experience & Responsive Portrait Walkthrough

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/07-mobile-route.png" alt="TripSplit Mobile Route Workspace with bottom navigation and FAB" width="320" />
      <br />
      <sub><strong>Mobile Workspace (390px)</strong> — Bottom tab bar, floating <code>+</code> Add Expense button &amp; Role Switcher</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/08-mobile-walkthrough.png" alt="TripSplit Mobile 9:16 Portrait Walkthrough Modal in Dark Mode" width="320" />
      <br />
      <sub><strong>Phone Portrait Walkthrough (9:16)</strong> — Auto-detected on phones with clickable chapter jumps</sub>
    </td>
  </tr>
</table>

---

## Interactive Demo & Walkthroughs

Clicking **Try Demo** (or **Watch & Try Rajasthan Demo**) opens an interactive walkthrough modal before handing you straight into the live, editable **`RAJ-DEMO`** workspace:

| Device | Video Asset | Resolution & Ratio | Interactive Chapters |
| :--- | :--- | :--- | :--- |
| **Desktop (`>= 768px`)** | [`tripsplit-demo-kickoff.mp4`](public/assets/tripsplit-demo-kickoff.mp4) | `1280 × 720` (`16:9` HD · 55s) | `0:00` Create & launch · `0:17` Route & explore · `0:25` Add expenses · `0:42` Balances & settle |
| **Mobile (`< 768px`)** | [`tripsplit-demo-kickoff-mobile.mp4`](public/assets/tripsplit-demo-kickoff-mobile.mp4) | `432 × 768` (`9:16` Portrait · 52s) | `0:00` Create & launch · `0:16` Route & explore · `0:22` Add expenses · `0:39` Balances & settle |

> [!TIP]
> Inside `/trip/RAJ-DEMO`, you can switch perspectives between **Aman (Admin)**, **Riya**, **Karan**, and **Neha (Day 4 Late Joiner)** in one click, replay the walkthrough anytime via **Watch guide**, or restore clean seed data via **Reset demo**.

---

## How the Solution Works

TripSplit models an entire group trip as a **live, synchronized workspace** organized around six connected stages:

1. **Create or Join a Trip (Account or Zero-Signup Guest)**
   - A Trip Admin creates a trip with a name, origin, destination, date range, and base currency (`INR`, `USD`, `EUR`, or `GBP`).
   - Account trips default to **`private`** with a revocable invite link (`/trip/<CODE>?invite=<TOKEN>`); quick guest trips open immediately without signup.
   - When a friend joins, TripSplit records their exact `joinedAt` timestamp automatically (and shows a sanitized *Invite Preview* first on private trips so no financial data leaks before joining).

2. **Build & Edit the Multi-Stop Route Together**
   - Travelers add intermediate stops anywhere between existing legs, reorder stops, edit arrival/departure schedules and notes, and choose a distinct travel mode per leg (**Car/Cab, Bus, Train, Flight, Bike/Scooter, Walking**).
   - Every stop is geocoded and plotted live on an **Interactive Google Map** with numbered pins, mode-colored route paths, and optional Google Routes road polylines.

3. **Discover Places at Every Stop**
   - Clicking **Guide** on any stop opens the **Explore Drawer**, fetching live nearby **Attractions, Local Food, Cafes, and Stays** via Google Places alongside an optional concise **Group Travel Brief** (Gemini with curated deterministic fallback).

4. **Log Shared Expenses with Automatic Fairness Filtering**
   - Any active member logs an expense (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`) using **Equal split** or **Exact amounts**.
   - Based on the expense date, TripSplit automatically filters out travelers who joined later (`expenseDate < joinedAt`) or left earlier (`expenseDate > leftAt`). Trip Admins can toggle an explicit, auditable **Admin Override** when an upfront booking legitimately includes a late joiner.

5. **Inspect Live Balances & Line-by-Line Audit Trails**
   - Every expense save atomically updates each traveler's **Paid**, **Consumed**, and **Net Balance** (`paid − consumed`) and broadcasts a real-time WebSocket event (`/ws?joinCode=...`) so every connected phone or laptop refreshes instantly.
   - Clicking any traveler opens a **Member Audit Drawer** explaining why they were `Included`, `Admin Override`, `Excluded (Joined later)`, `Excluded (Left earlier)`, or `Excluded (Partial group)` for every single expense.

6. **Analyze Costs & Settle with Minimal Transfers**
   - The **Settlement Dashboard** renders Category-Wise, Day-Wise, and Paid-vs-Consumed Recharts visualizations alongside a **Minimal Settlement Plan** that collapses circular debts into the fewest possible transfers, with 1-click summary copy for WhatsApp/chat and an Admin **Close & settle** lock.

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🗺️ Multi-Stop Route Planner &amp; Maps</h3>
      <ul>
        <li>Origin, final destination &amp; unlimited intermediate stops with schedules and shared notes.</li>
        <li><strong>Insert stops between any two legs</strong>, reorder safely, or delete with automatic leg reconciliation.</li>
        <li>Per-leg travel modes: <strong>Car/Cab, Bus, Train, Flight, Bike/Scooter, Walking</strong>.</li>
        <li>Interactive <strong>Google Map</strong> with numbered markers, mode-colored lines, optional road routing, Places Autocomplete &amp; stop Explore drawer.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>💸 Deterministic Expense &amp; Fairness Engine</h3>
      <ul>
        <li>Supports <strong>Equal split</strong>, <strong>Exact custom amounts</strong>, partial group subsets, and fixed/upfront bookings.</li>
        <li>Automatic <strong>late-joiner</strong> &amp; <strong>early-exit</strong> filtering based on member timestamps.</li>
        <li>Auditable <strong>Admin Overrides</strong> surfaced visibly on expense rows and inside the Member Audit Drawer.</li>
        <li><strong>Zero-drift integer minor-unit math</strong> (paise/cents) — never floating-point rounding drift.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📊 Live Balances &amp; Minimal Settlement</h3>
      <ul>
        <li>Running net balance per traveler (<em>Owed</em> vs. <em>Owes</em>) and Paid vs. Consumed comparison bars.</li>
        <li>Click any traveler for a <strong>line-by-line audit drawer</strong> explaining every inclusion or exclusion.</li>
        <li><strong>Greedy debt simplification</strong> collapsing circular <code>A → B → C → A</code> debts into minimal transfers.</li>
        <li>Category breakdown, day-wise spending trend, and paid-vs-consumed Recharts visuals + 1-click summary copy.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>🔐 Accounts, Privacy &amp; Real-Time Sync</h3>
      <ul>
        <li><strong>Private trips</strong> restricted to verified members with <strong>revocable &amp; rotatable invite links</strong>.</li>
        <li>Friends can still join private invites without signing up (via HMAC-signed per-trip guest tokens) and claim their profile later.</li>
        <li><strong>Real-time WebSocket sync</strong> (<code>/ws?joinCode=</code>) with optimistic concurrency locks (<code>routeVersion</code>).</li>
        <li>Full <strong>Light Mode &amp; Pure-Black Dark Mode</strong> parity across desktop and mobile viewports.</li>
      </ul>
    </td>
  </tr>
</table>

---

## Approach & Logic

Our engineering approach centers on **deterministic correctness**, **clean separation of pure domain logic from I/O**, and **real-world resilience**:

### 1. System Architecture

```mermaid
flowchart TB
    subgraph Client["React 19 + TypeScript + Vite SPA"]
        LP["Landing Page & Responsive<br/>Walkthrough Modal (16:9 / 9:16)"]
        DASH["My Trips Dashboard<br/>(Account Mode)"]
        WS_UI["Trip Workspace (5 Tabs)<br/>Route · Expenses · Balances · Members · Settle"]
        CTX["AuthContext (JWT) · ThemeContext · Toast"]
    end

    subgraph Server["Express 4 + WebSocket Server (server.ts)"]
        API["REST API & Auth / Privacy Gate<br/>Optimistic routeVersion Locks"]
        WSHUB["WebSocket Room Hub<br/>/ws?joinCode=..."]
        PROXIES["Google Maps / Places / Geocode<br/>& Optional Gemini Suggestions Proxy"]
    end

    subgraph Engines["Pure Deterministic Engines (src/lib/)"]
        FIN["finance/engine.ts<br/>Minor-Unit Splits & Greedy Settlement"]
        RTE["route/engine.ts<br/>Insert, Reorder & Leg Reconciliation"]
    end

    subgraph Data["Persistence Layer (repository.ts)"]
        SUPA[("Supabase Auth & PostgreSQL<br/>RLS + Atomic PL/pgSQL RPCs")]
        LOCAL[("Local JSON Store<br/>Zero-Config Fallback")]
    end

    LP & DASH & WS_UI <-->|"REST JSON (/api/*)"| API
    WS_UI <-->|"Live Sync Events"| WSHUB
    API --> FIN & RTE
    API --> PROXIES
    API --> SUPA
    API -.->|"Fallback if no keys"| LOCAL
```

---

### 2. Deterministic Finance & Fairness Logic (`src/lib/finance/engine.ts`)

```mermaid
flowchart LR
    A["Expense Amount<br/>(e.g. ₹1,000.00)"] -->|"toMinor()"| B["Integer Minor Units<br/>(100000 paise)"]
    B --> C["Eligibility Filter<br/>joinedAt ≤ expenseDate ≤ leftAt<br/>(+ Auditable Admin Override)"]
    C --> D["Deterministic Split<br/>floor(amt/n) + remainder<br/>sorted by memberId"]
    D --> E["Net Balances<br/>paidMinor − consumedMinor<br/>(Guaranteed Zero-Sum)"]
    E --> F["Greedy Two-Pointer<br/>Debt Simplification<br/>(≤ N − 1 Transfers)"]
```

- **Integer Minor-Unit Accounting**: Every amount converts to integer minor units (`₹100.00 → 10000` paise) before any arithmetic. This completely prevents IEEE-754 floating-point drift (`0.1 + 0.2 !== 0.3`).
- **Timestamp Eligibility**: Calendar dates (`YYYY-MM-DD`) normalize to end-of-day UTC (`T23:59:59.999Z`) so a traveler joining on Day `K` is eligible for Day `K` expenses while automatically excluded from Days `1..K-1`. Early leavers (`leftAt !== null`) are excluded from expenses dated after `leftAt`.
- **Zero-Drift Remainder Allocation**: Participants are deduplicated and sorted lexicographically by `memberId`. Each receives `Math.floor(amountMinor / n)`, and the remaining `amountMinor % n` single minor units are assigned to the first `remainder` sorted participants—guaranteeing `sum(shares) === amountMinor` identically on client and server.
- **Greedy Debt Simplification**: Members are partitioned into Creditors (`net > 0`) and Debtors (`net < 0`), sorted descending by magnitude (tie-broken by `memberId`), and matched via a two-pointer greedy sweep—eliminating circular `A → B → C → A` debts and guaranteeing at most `N − 1` transfers.
- **Strict AI Boundary**: Gemini (`@google/genai`) is isolated exclusively to optional travel briefings in `/api/suggestions` and never performs financial calculations.

#### Canonical Rajasthan Trip (`RAJ-DEMO`) Math Proof

| Expense | Day | Paid By | Total | Eligible Participants & Exact Shares | Rule Demonstrated |
| :--- | :---: | :--- | ---: | :--- | :--- |
| Jaipur Hotel Booking | Day 1 | Aman | ₹9,000 | Aman, Riya, Karan (`₹3,000` each) | Neha auto-excluded (joins Day 4) |
| Jaipur Group Dinner | Day 2 | Riya | ₹2,400 | Aman, Riya, Karan (`₹800` each) | Neha auto-excluded (joins Day 4) |
| Pushkar Scooter Rental | Day 4 | Karan | ₹1,200 | Aman, Riya, Karan, Neha (`₹300` each) | Late joiner included on Day 4 |
| Udaipur Boat Ride & Snacks | Day 5 | Aman | ₹1,000 | Aman, Riya, Karan (`₹333.33 / ₹333.33 / ₹333.34`) | Partial subset + zero-drift rounding |

**Final Minimal Transfers (3 payments, 0 circular debts)**: `Karan → Aman ₹3,233.34` · `Riya → Aman ₹2,033.33` · `Neha → Aman ₹300.00`

### 3. Route Graph Integrity & Concurrency (`src/lib/route/engine.ts`)
- Stops maintain a strictly contiguous `orderIndex` (`0..N-1`) with automatically derived `stopType` (`origin`, `intermediate`, `destination`).
- Inserting, reordering, or deleting a stop runs through pure reconciliation functions that preserve unchanged consecutive leg travel modes (`fromStopId → toStopId`) and bridge or split affected legs cleanly.
- Every structural route mutation checks an optimistic concurrency token (`expectedRouteVersion`); stale concurrent edits receive HTTP `409 Conflict` while WebSocket room broadcasts keep all clients synchronized.

### 4. Privacy & Access Control (`src/server/auth.ts`)

| Visibility | Created By | Workspace Access | Invite Link Controls | Role Switcher |
| :--- | :--- | :--- | :--- | :---: |
| **`private`** | Signed-in account | Verified members only (Supabase JWT or HMAC guest member token) | Pause / resume & rotate revocable `inviteToken` | Disabled |
| **`guest`** | No-signup user | Anyone with join code or link | Standard shareable link | Enabled |
| **`demo`** | Built-in (`RAJ-DEMO`) | Public evaluator sandbox | Shareable `RAJ-DEMO` code | Enabled + Reset |

Opening a private invite URL (`/trip/TRP-XXXX?invite=<token>`) returns a sanitized **Invite Preview** (trip title, route cities, dates, member count—zero expenses or private notes) until the friend joins with an account or as a guest.

---

## Assumptions Made

To keep the product predictable, transparent, and practical for real group travel, the following assumptions were made:

| Area | Assumption & Rationale |
| :--- | :--- |
| **Single Base Currency per Trip** | Each trip uses one base currency (`INR`, `USD`, `EUR`, or `GBP`) with 2 decimal minor units (`100` paise/cents per unit). Multi-currency live FX conversion is intentionally out of scope so every settlement figure remains deterministic and auditable without fluctuating exchange rates. |
| **Day-Level Expense Eligibility** | Expenses are dated by calendar day (`YYYY-MM-DD`) and normalized to `23:59:59.999Z` UTC. We assume a traveler who joins at any time on Day `K` is eligible for Day `K` shared expenses (e.g., Neha joining Day 4 morning participates in Day 4 expenses) while automatically excluded from Days `1..K-1`. |
| **Debt Simplification Objective** | Settlement minimizes the **total number of transfers** (`≤ N − 1`) using a deterministic greedy creditor/debtor matcher rather than preserving original pairwise IOUs (e.g., if `A → B → C`, `A` pays `C` directly). |
| **Remainder Cent/Paisa Allocation** | When an equal split cannot divide evenly (e.g., `₹1,000 ÷ 3`), the extra `1–2` paise/cents are assigned deterministically by lexicographically sorted `memberId` so every device computes the exact same totals without randomness. |
| **Settlement Calculation vs. Payment Execution** | TripSplit calculates exact minimal settlement instructions and generates a shareable summary for UPI/bank/cash settlement; it does not execute real payment gateway transfers. |
| **Trip Admin Governance** | The trip creator starts as **Trip Admin** and holds authority to toggle eligibility overrides, manage member roles/early-exits, pause or rotate private invite links, and close/reopen the trip. At least one active Trip Admin is always protected from demotion. |
| **Guest Identity & Device Persistence** | On no-signup `guest` trips, member selection is stored locally in the browser for zero-friction collaboration. On `private` account trips, guest invitees receive an HMAC-signed per-trip session token tied to their browser until they claim their profile into a full account. |
| **Graceful External Service Fallbacks** | Supabase, Google Maps Platform, and Gemini API keys are optional for local evaluation: if omitted, TripSplit falls back cleanly to atomic local JSON persistence (`.data/tripsplit-store.json`), curated city coordinates, and deterministic travel briefings so the app never crashes out-of-the-box. |

---

## Quick Start

### 1. Install & Run Locally (Zero Config Required)

```bash
npm install
cp .env.example .env   # Optional — runs out-of-the-box with local storage & curated guides
npm run dev            # Full-stack Express + Vite + WebSocket server on http://localhost:3000
```

### 2. Build, Typecheck & Run All Tests

```bash
npm run lint                                # TypeScript typecheck (tsc --noEmit)
npx tsx --test src/lib/__tests__/*.test.ts  # All 23 unit tests across 3 suites
npm run build                               # Production Vite bundle -> dist/
npm start                                   # Serve production build on port 3000
```

> [!TIP]
> **Using Supabase Auth on the free tier?** Supabase's default mailer is rate-limited to 2 emails/hour. To enable instant sign-ups without hitting email limits, either turn off **Confirm email** under **Authentication → Providers → Email**, configure custom SMTP, or add `SUPABASE_SERVICE_ROLE_KEY` in `.env`.

### Supabase SQL Migrations (Optional Cloud Persistence)

Run these two SQL files in order inside the **Supabase SQL Editor**:
1. [`supabase/schema.sql`](supabase/schema.sql) — Core tables (`trips`, `members`, `stops`, `legs`, `expenses`, `expense_splits`) + atomic PL/pgSQL RPCs.
2. [`supabase/auth_privacy_migration.sql`](supabase/auth_privacy_migration.sql) — `profiles` table, trip visibility/revocable invite columns, member ownership claiming, and Row Level Security policies.

Check `GET /api/health` anytime to verify live storage mode (`supabase` vs `local`) and schema readiness.

---

## Reference Documentation

<details>
<summary><strong>⚙️ Environment Variables (.env)</strong></summary>

<br />

| Variable | Required | Scope | Purpose |
| :--- | :---: | :--- | :--- |
| `PORT` | No | Server | HTTP/WebSocket port (default `3000`). |
| `APP_URL` | No | Server | Public URL for generated invite links. |
| `NEXT_PUBLIC_SUPABASE_URL` *(or `SUPABASE_URL`)* | No | Server | Supabase project URL for Postgres & Auth. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(or `SUPABASE_ANON_KEY`)* | No | Server | Supabase anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | No | Server | Optional service-role key for instant confirmed account creation & server Postgres access. |
| `SESSION_SECRET` | No | Server | HMAC signing key for guest member tokens (auto-generated if omitted). |
| `VITE_GOOGLE_MAPS_API_KEY` | No | Client & Server | Google Maps Platform key (Maps JS, Places Autocomplete, Nearby Explore, Geocoding, Routes). |
| `GEMINI_API_KEY` | No | Server | Optional Gemini API key for `/api/suggestions` travel briefs (uses curated fallback if omitted). |

</details>

<details>
<summary><strong>🔌 API &amp; WebSocket Reference (24 Endpoints + Live Sync)</strong></summary>

<br />

#### Auth & Accounts
- `POST /api/auth/signup` — Create an account (`email`, `password`, `displayName`)
- `POST /api/auth/login` — Email & password sign-in
- `GET /api/auth/me` — Resolve active user profile from `Authorization: Bearer`
- `GET /api/my-trips` — List all trips owned or joined by the authenticated user

#### Trips, Demo & Invite Privacy
- `GET /api/health` — Storage mode, schema readiness & integration diagnostics
- `POST /api/demo/launch` — Load or reset (`{ reset: true }`) `RAJ-DEMO`
- `POST /api/trips` — Create a `private` or `guest` trip
- `GET /api/trips/:joinCode` — Fetch full trip bundle or private `invite_preview` (`?invite=<token>`)
- `PATCH /api/trips/:tripId/status` — Close/lock or reopen trip (Trip Admin)
- `PATCH /api/trips/:tripId/invite` — Pause or re-enable private invite link (Trip Admin)
- `POST /api/trips/:tripId/invite/rotate` — Revoke old invite links and issue a new token (Trip Admin)

#### Members, Route Stops, Legs & Expenses
- `POST /api/trips/:tripId/members` — Join trip (records `joinedAt`; validates private invite token)
- `POST /api/trips/:tripId/members/:memberId/claim` — Link a guest profile to the signed-in account
- `PATCH /api/trips/:tripId/members/:memberId` — Update role, mark early exit (`leftAt`), or reactivate
- `POST /api/trips/:tripId/stops/insert` — Insert stop between any two stops (`expectedRouteVersion` lock)
- `POST /api/trips/:tripId/stops/reorder` — Reorder stops & preserve unchanged leg travel modes
- `PATCH /api/trips/:tripId/stops/:stopId` — Edit stop details, schedule, coordinates, or notes
- `DELETE /api/trips/:tripId/stops/:stopId` — Delete stop & bridge surrounding legs
- `PATCH /api/trips/:tripId/legs/:legId` — Update travel mode between consecutive stops
- `POST /api/trips/:tripId/expenses` — Create or update an expense and validated splits atomically
- `DELETE /api/trips/:tripId/expenses/:expenseId` — Delete expense & recalculate balances

#### Maps, Explore & Real-Time WebSockets
- `GET /api/geocode?q=...` — Worldwide place geocoding via Google Geocoding API
- `GET /api/explore/places` — Nearby Attractions, Local Food, Cafes & Stays via Google Places API
- `POST /api/suggestions` — Stop-specific group travel brief via Gemini (with curated fallback)
- `WS /ws?joinCode=<JOIN_CODE>` — Room-scoped live broadcasts (`connected`, `trip_updated`)

</details>

<details>
<summary><strong>📁 Project Directory Tree</strong></summary>

<br />

```text
├── server.ts                         # Express API, WebSocket room hub, Vite dev / static prod server
├── public/assets/                    # Desktop (16:9) & Mobile (9:16) walkthrough videos + posters
├── docs/screenshots/                 # README visual tour screenshots (desktop & mobile)
├── supabase/
│   ├── schema.sql                    # Core relational schema + atomic PL/pgSQL RPCs
│   └── auth_privacy_migration.sql    # Profiles, visibility, revocable invites & RLS policies
└── src/
    ├── App.tsx                       # Routing + Auth, Theme & Toast providers
    ├── types/trip.ts                 # Shared domain types
    ├── components/
    │   ├── auth/                     # AuthModal (email/password login & signup)
    │   ├── dashboard/                # MyTripsDashboard
    │   ├── landing/                  # LandingPage, CreateTripForm, JoinTripForm, DemoKickoffModal
    │   ├── maps/                     # InteractiveRouteMap, PlaceAutocompleteInput
    │   ├── trip/                     # TripWorkspace, RouteTab, ExpensesTab, ExpenseModal,
    │   │                             # BalancesTab, MembersTab, SettlementDashboard, InviteModal,
    │   │                             # RoleSwitcherBar, StopSuggestionsDrawer, MemberJoinGate
    │   └── ui/                       # Modal, Toast, ThemeToggle, StateCards
    ├── lib/
    │   ├── api/                      # Typed API & WebSocket client
    │   ├── auth/                     # AuthContext & invite link/code parser
    │   ├── demo/                     # Canonical RAJ-DEMO seed builder
    │   ├── explore/                  # Distance, currency price formatting, filtering & cache keys
    │   ├── finance/                  # Pure minor-unit splitting & greedy debt simplification
    │   ├── route/                    # Pure stop insert, reorder, delete & leg reconciliation
    │   ├── suggestions/              # Deterministic curated stop travel guides
    │   └── __tests__/                # 23 unit tests (tripsplit, auth_access, explore)
    └── server/                       # Auth/JWT, Places proxy, Geocoder, Privacy meta, Supabase/Local store
```

</details>

---

## Testing & Edge-Case Verification

Run all **23 unit tests across 3 deterministic suites**:

```bash
npx tsx --test src/lib/__tests__/*.test.ts
```

| Test Suite | Tests | What It Verifies |
| :--- | :---: | :--- |
| [`src/lib/__tests__/tripsplit.test.ts`](src/lib/__tests__/tripsplit.test.ts) | 10 | Late-joiner exclusion & Admin Override, early-exit exclusion, partial-group splits, payer-in-split zero self-debt, uneven minor-unit rounding (`₹1,000 ÷ 3`), exact & partial circular debt simplification, exact-split validation, mid-route stop insertion & reordering, and end-to-end Rajasthan Trip math. |
| [`src/lib/__tests__/auth_access.test.ts`](src/lib/__tests__/auth_access.test.ts) | 9 | Private trip denials, sanitized invite previews, paused/rotated invite rejection (`INVITE_REVOKED`), cross-trip guest token isolation, private vs. demo admin enforcement, invite URL/code parsing, and HMAC token tamper rejection. |
| [`src/lib/__tests__/explore.test.ts`](src/lib/__tests__/explore.test.ts) | 4 | Currency-aware price formatting, Haversine distance calculation, deterministic place filtering/sorting, and cache key normalization. |

<details>
<summary><strong>✅ Full Edge-Case Matrix</strong></summary>

<br />

| Scenario | Verified Behavior |
| :--- | :--- |
| **Person joins mid-trip** | Automatically excluded from prior expenses unless Trip Admin toggles an auditable override. |
| **Person leaves early** | `leftAt` timestamp excludes them from all expenses dated after exit. |
| **Partial group expense** | Only selected participants are charged; non-participants have `0` net delta. |
| **Payer included in split** | `net = paidMinor − consumedMinor`; payer never owes themselves. |
| **Uneven division (`₹1,000 ÷ 3`)** | Integer minor-unit remainder distribution guarantees exact zero drift (`₹333.34 + ₹333.33 + ₹333.33`). |
| **Circular debts (`A → B → C → A`)** | Greedy matcher collapses exact cycles to `0` transfers and partial cycles to ≤ `N − 1` transfers. |
| **Concurrent route edits** | Optimistic `routeVersion` check returns HTTP `409` on stale writes and syncs via WebSockets. |
| **Mid-route stop insert / reorder** | Shifts `orderIndex`, reconciles `stopType`, and preserves unchanged leg travel modes. |
| **Revoked private invite link** | Pausing or rotating immediately returns `INVITE_REVOKED` for new visitors while existing members keep access. |

</details>
