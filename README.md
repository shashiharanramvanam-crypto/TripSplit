# TripSplit — Collaborative Multi-Stop Group Trip Planner & Expense Settlement

**TripSplit** is a real-time, mobile-first collaborative web application where a group of travelers can plan a shared multi-stop itinerary with distinct per-leg travel modes, track shared expenses with automatic late-joiner and early-exit fairness rules, inspect live running balances and per-member audit trails, and generate an end-of-trip cost analytics and minimal debt settlement plan.

---

## Core Features

1. **Trip & Group Collaboration**
   - Create trips with name, origin, destination, date range, and base currency (`INR`, `USD`, `EUR`, `GBP`).
   - Invite friends via shareable link (`/trip/<JOIN_CODE>`) or 8-character join code — zero signup friction.
   - Mid-trip joiners automatically record their `joinedAt` timestamp; Trip Admins can mark early leavers (`leftAt`), reactivate members, or manage `Admin` / `Member` roles (with last-admin protection).
   - Real-time multi-user sync over WebSockets (`ws`) backed by authoritative server-side persistence and optimistic version locking (`routeVersion`).
2. **Multi-Stop Route Planner**
   - Supports Origin, Destination, and unlimited Intermediate Stops with planned arrival/departure timestamps, stay duration, and shared notes.
   - Insert a new stop directly **between any two existing stops**, reorder stops safely, edit, or delete stops with automatic leg reconciliation.
   - Distinct travel mode selector between every consecutive stop pair: **Car / Cab, Bus, Train, Flight, Bike / Scooter, Walking**.
3. **Deterministic Expense Tracking**
   - Quick expense logging with Title, Amount, Category (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`), Date, Payer, Fixed/Upfront flag, and Split Type (`Equal` or `Exact`).
   - Automatic late-joiner and early-exit eligibility filtering with explicit **Admin Override** support logged visibly in the audit trail.
4. **Live Running Balances & End-of-Trip Settlement**
   - Running net balance per traveler (who is owed vs. who owes) and Paid vs. Consumed bars.
   - End-of-trip dashboard featuring Total Trip Cost, Per-Person Average, Category-Wise Breakdown chart, Day-Wise Spending Trend chart, Paid vs. Actual Consumed comparison chart, and Minimal Debt-Simplified Settlement Plan.

---

## Extra Features Implemented

- **Interactive Multi-Stop Leaflet Map**: Plots geocoded stops with numbered markers and color-coded polyline legs per travel mode (OpenStreetMap tiles, no paid map key required).
- **Stop Guide & Travel Suggestions (`/api/suggestions`)**: Optional server-side Gemini (`gemini-4-hydrogen`) travel recommendations (Places to Visit, Local Food, Group Travel Tip, and next-leg travel time notes) with instant deterministic curated fallback.
- **Line-by-Line Member Audit Drawer**: Click any traveler on the Balances tab to inspect every trip expense and see exactly why they were `Included`, `Admin Override`, `Excluded (Joined later)`, `Excluded (Left earlier)`, or `Excluded (Partial group)`.
- **Before-vs-After Debt Simplification Proof**: Displays exact reduction from raw pairwise obligations to minimal transfers.
- **1-Click Copy Settlement Summary**: Generates a clean WhatsApp/text-ready settlement breakdown.
- **Pre-Filled Canonical Rajasthan Demo (`RAJ-DEMO`) + Evaluator Role Switcher**: Launch directly from `/` and toggle perspective between `Aman (Admin)`, `Riya`, `Karan`, and `Neha (Day 4 Late Joiner)` in one click.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, `lucide-react`, `recharts`, `leaflet`
- **Backend & Real-Time**: Node.js, Express, `ws` (WebSockets room broadcast), atomic file-backed persistence (plus complete Supabase/PostgreSQL schema & PL/pgSQL atomic RPCs in `supabase/schema.sql`)
- **AI Suggestions (Optional)**: `@google/genai` (server-side only, never used for arithmetic)
- **Testing**: Built-in `node:test` + `tsx` deterministic finance & route test suite

---

## Local Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (optional — app runs out-of-the-box with zero API keys required):
   - `GEMINI_API_KEY` *(optional)*: Enables live Gemini stop recommendations on `/api/suggestions`. Falls back automatically to curated recommendations if omitted.
   - `APP_URL` *(optional)*: Public deployment URL.
   - `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(optional)*: For deploying the included `supabase/schema.sql` PostgreSQL schema.
3. Run unit tests:
   ```bash
   npm test
   ```
4. Start the full-stack server (port `3000`):
   ```bash
   npm run dev
   ```

---

## How the Deterministic Financial & Fairness Engine Works

All monetary amounts are converted to **integer minor units** (paise/cents: `₹100.00 = 10000`) via `toMinor()` before any arithmetic occurs. Floating-point rupee/dollar math is never used for splits, balances, or settlements.

### 1. Late-Joiner & Early-Exit Eligibility (`isMemberEligibleForExpense`)
- Calendar dates (`YYYY-MM-DD`) are normalized to end-of-day UTC (`YYYY-MM-DDT23:59:59.999Z`) so a traveler joining on Day `K` is automatically eligible for Day `K` expenses while excluded from Days `1..K-1`.
- If `expenseDate < member.joinedAt`, the member is marked `late_joiner` and excluded by default.
- If `member.leftAt !== null && expenseDate > member.leftAt`, the member is marked `early_exit` and excluded by default.
- Trip Admins may toggle an explicit override (`isAdminOverride = true`), which persists on that `ExpenseSplit` and surfaces clearly in both the expense row and the Member Audit Drawer.

### 2. Zero-Drift Minor-Unit Rounding (`allocateEqualSplit`)
- Participants are deduplicated and sorted lexicographically by `memberId` for deterministic distribution.
- Each participant receives `Math.floor(amountMinor / n)`, and the remaining `amountMinor % n` single minor units are assigned to the first `remainder` sorted participants.
- Invariant guaranteed: `sum(shareMinor) === amountMinor` for all inputs (e.g., `₹1,000 / 3` → `₹333.34`, `₹333.33`, `₹333.33` = exact `₹1,000.00`).

### 3. Minimal Debt Simplification (`simplifyDebts`)
- Each member's net balance is computed as `paidMinor - consumedMinor`.
- Creditors (`net > 0`) and Debtors (`net < 0`) are sorted descending by magnitude (tie-broken by `memberId`).
- A two-pointer greedy matcher pairs the largest remaining debtor with the largest remaining creditor, eliminating all circular debts (`A → B → C → A`) and guaranteeing at most `N - 1` transfers.

---

## Edge Cases Handled (Section 5 Matrix)

| Scenario | Implementation & Verification |
| :--- | :--- |
| **Person joins mid-trip** | `isMemberEligibleForExpense` excludes them from prior expenses unless Admin enables override (`Test 1`). |
| **Person leaves early** | `leftAt` timestamp excludes them from expenses dated after exit (`Test 2`). |
| **Expense split among subset** | Splits affect only selected participant IDs; others have `0` delta (`Test 3`). |
| **Same person pays & is in split** | `net = paidMinor - consumedMinor`; payer never owes themselves (`Test 4`). |
| **Uneven division rounding** | Integer minor-unit remainder distribution guarantees exact zero drift (`Test 5`). |
| **Circular debts (A→B→C→A)** | Greedy creditor/debtor simplification collapses exact cycles to `0` transfers and partial cycles to minimal transfers (`Test 6`). |
| **Concurrent edits by two users** | Optimistic concurrency via `routeVersion` returns HTTP `409` on stale writes and auto-refreshes via WebSocket sync; atomic SQL RPCs included in `supabase/schema.sql`. |
| **New stop inserted mid-route** | `insertStopBetween` shifts `orderIndex`, updates `stopType`, and splits the enclosing leg with chosen travel modes (`Test 8`). |
| **Travel mode changed between stops** | `PATCH /api/trips/:tripId/legs/:legId` persists and broadcasts updated travel mode immediately (`Test 9`). |
