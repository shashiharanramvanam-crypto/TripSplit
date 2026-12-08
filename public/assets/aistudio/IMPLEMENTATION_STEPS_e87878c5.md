# IMPLEMENTATION_STEPS.md — Step-by-Step Build Script for TripSplit

> **Instructions for the AI Agent**:
> Execute this file **strictly one step at a time, in order**.
> Before starting any step, read the referenced sections of `BASE.md`.
> Do NOT skip any Verification Gate. Only proceed to Step `N + 1` once Step `N`'s Verification Gate passes cleanly.

---

## Step 1: Project Initialization & Tooling Setup
**Read in `BASE.md`**: Sections 2, 3, 4.

### Tasks
1. Initialize a Next.js App Router project in the workspace root (`PromptwarsxGDGIITP/`) with TypeScript, Tailwind CSS, ESLint, and `src/` directory:
   - Ensure existing files (`BASE.md`, `IMPLEMENTATION_STEPS.md`, `.freebuff/` if present) are preserved. If `create-next-app` refuses a non-empty directory, scaffold into a temp subfolder and move files cleanly into root, or initialize `package.json` + Next.js config directly.
2. Install dependencies:
   - Runtime: `@supabase/supabase-js`, `lucide-react`, `recharts`, `leaflet`, `react-leaflet`
   - Dev: `vitest`, `@types/leaflet`
3. Create `.env.example` containing:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY`
4. Verify `.gitignore` ignores `.env*` (except `.env.example`), `.next/`, `node_modules/`, and coverage artifacts.
5. Configure `vitest.config.ts` with `@/*` path alias matching `tsconfig.json` and add `"test": "vitest run"` to `package.json`.

### Verification Gate
- Run `npm run lint` and `npx tsc --noEmit` (must exit with code `0`).
- Confirm `.env.example` exists and contains zero real credentials.

---

## Step 2: Domain Types & Minor-Unit Currency Helpers
**Read in `BASE.md`**: Sections 5, 6.1.

### Tasks
1. Create `src/types/trip.ts` with all exact interfaces and union types from `BASE.md` Section 5 (`CurrencyCode`, `TripStatus`, `MemberRole`, `StopType`, `TravelMode`, `ExpenseCategory`, `SplitType`, `Trip`, `Member`, `Stop`, `RouteLeg`, `ExpenseSplit`, `Expense`, `TripBundle`).
2. Also export helper UI/analytics DTO types in `src/types/trip.ts`:
   - `MemberBalance` (`memberId`, `name`, `role`, `isActive`, `paidMinor`, `consumedMinor`, `netBalanceMinor`)
   - `SettlementTransfer` (`fromMemberId`, `toMemberId`, `amountMinor`)
   - `AuditStatus` (`'INCLUDED' | 'ADMIN_OVERRIDE' | 'EXCLUDED_LATE_JOINER' | 'EXCLUDED_EARLY_EXIT' | 'EXCLUDED_PARTIAL_SPLIT'`)
   - `MemberAuditItem`
   - `TripAnalytics` (`totalSpendMinor`, `perPersonAverageMinor`, `categoryBreakdown`, `dayWiseTrend`, `memberBalances`, `rawTransferCount`, `simplifiedTransfers`)
3. Create `src/lib/finance/currency.ts` implementing:
   - `CURRENCY_CONFIG` map for `INR`, `USD`, `EUR`, `GBP`
   - `toMinor(decimalAmount: number): number` (throws on negative or NaN)
   - `fromMinor(minor: number): number`
   - `formatMoney(minor: number, currency: CurrencyCode): string` (handles negative signs cleanly like `-₹3,200`, omits `.00` when `minor % 100 === 0` or formats consistently with `2` decimals when fractional paise exist).

### Verification Gate
- Run `npx tsc --noEmit` (must pass with zero errors).

---

## Step 3: Deterministic Finance, Eligibility & Settlement Engine
**Read in `BASE.md`**: Sections 2, 6.2.

### Tasks
Create `src/lib/finance/calculator.ts` with pure, side-effect-free TypeScript functions:
1. `isMemberEligibleForExpense(member: Member, expenseDateIso: string): { eligible: boolean; reason: 'active' | 'late_joiner' | 'early_exit' }`
   - Compare parsed UTC timestamps (`Date.parse`).
   - Return `late_joiner` if `expenseMs < joinedMs`.
   - Return `early_exit` if `member.leftAt !== null && expenseMs > leftMs`.
   - Otherwise return `eligible: true, reason: 'active'`.
2. `normalizeExpenseDateIso(dateStr: string): string`
   - If `dateStr` is date-only (`YYYY-MM-DD`), convert to `YYYY-MM-DDT23:59:59.999Z` so a member joining on Day `K` (`00:00:00Z` or mid-day) is automatically eligible for Day `K` expenses while excluded from Day `1..K-1` expenses.
   - If `dateStr` already contains time (`T`), preserve valid ISO timestamp.
3. `allocateEqualSplit(amountMinor: number, participantIds: string[]): Array<{ memberId: string; shareMinor: number }>`
   - Deduplicate & sort `participantIds` ascending.
   - Integer division `base = Math.floor(amountMinor / n)`, `rem = amountMinor % n`.
   - First `rem` participants get `base + 1`, remaining get `base`.
   - Assert exact sum invariant `sum === amountMinor`.
4. `validateExactSplit(amountMinor: number, shares: Array<{ memberId: string; shareMinor: number }>): { valid: boolean; sumMinor: number; differenceMinor: number }`
   - Ensure every `shareMinor` is a finite integer `>= 0` and `sum === amountMinor`.
5. `computeMemberBalances(members: Member[], expenses: Expense[]): MemberBalance[]`
   - Accumulate `paidMinor` and `consumedMinor` across all expenses and splits.
   - `netBalanceMinor = paidMinor - consumedMinor`.
6. `computeRawPairwiseTransferCount(expenses: Expense[]): number`
   - Aggregate pairwise debts (`split.memberId -> expense.paidByMemberId`) ignoring self-splits (`split.memberId === expense.paidByMemberId`), net reciprocal `A<->B` pairs, and return count of non-zero directional obligations.
7. `simplifyDebts(balances: MemberBalance[]): SettlementTransfer[]`
   - Implement greedy max-creditor / max-debtor matching with deterministic sorting (amount desc, `memberId` asc) so circular debts (`A→B→C→A`) simplify to minimal transfers (`<= N - 1`).
8. `computeMemberAudit(member: Member, expenses: Expense[]): MemberAuditItem[]`
   - Classify every trip expense for `member` as `INCLUDED`, `ADMIN_OVERRIDE`, `EXCLUDED_LATE_JOINER`, `EXCLUDED_EARLY_EXIT`, or `EXCLUDED_PARTIAL_SPLIT`.
9. `computeTripAnalytics(members: Member[], expenses: Expense[]): TripAnalytics`
   - Compute `totalSpendMinor`, `perPersonAverageMinor`, `categoryBreakdown` (all 6 categories, sorted or fixed order), `dayWiseTrend` (grouped by `YYYY-MM-DD` ascending with daily + cumulative minor amounts), `memberBalances`, `rawTransferCount`, and `simplifiedTransfers`.

### Verification Gate
- Run `npx tsc --noEmit` (must pass).

---

## Step 4: Pure Multi-Stop Route Engine & Comprehensive Test Suite (TDD)
**Read in `BASE.md`**: Sections 6.3, 9.

### Tasks
1. Create `src/lib/route/routeOps.ts` implementing:
   - `normalizeStops(stops: Stop[]): Stop[]` — sorts by `orderIndex`, assigns contiguous `0..N-1`, sets `stopType` (`origin` at `0`, `destination` at `N-1`, `intermediate` in between; if `N === 1`, `'origin'`).
   - `buildLegsFromStops(tripId: string, orderedStops: Stop[], existingLegs: RouteLeg[], defaultMode?: TravelMode): RouteLeg[]` — preserves `travelMode` for unchanged consecutive `(fromStopId, toStopId)` pairs.
   - `insertStopBetween(tripId: string, stops: Stop[], legs: RouteLeg[], insertAfterIndex: number, newStopInput: Omit<Stop, 'orderIndex' | 'stopType'>, modeBefore: TravelMode, modeAfter: TravelMode): { stops: Stop[]; legs: RouteLeg[] }`.
   - `reorderStopsPure(tripId: string, stops: Stop[], legs: RouteLeg[], orderedStopIds: string[]): { stops: Stop[]; legs: RouteLeg[] }`.
2. Create `src/lib/demo/rajasthanSeed.ts` exporting pure canonical data builders for the Section-9 Rajasthan Trip (`Aman`, `Riya`, `Karan`, `Neha`; `Delhi -> Jaipur -> Ajmer -> Pushkar -> Udaipur`; Day 1 hotel `₹9,000` fixed upfront, Day 2 dinner `₹2,400`, Day 4 scooter `₹1,200`, Day 5 boat ride `₹1,000` for uneven rounding).
3. Create `src/lib/__tests__/tripsplit.test.ts` testing EVERY single requirement & Section-5 edge case:
   - Test 1: Mid-trip joiner excluded from earlier expenses unless `isAdminOverride = true`.
   - Test 2: Early leaver excluded from expenses dated after `leftAt`.
   - Test 3: Partial group split affects ONLY selected participants.
   - Test 4: Payer included in split (`paidMinor - consumedMinor` nets properly; payer does not owe themselves).
   - Test 5: Uneven rounding (`100000 / 3`, `10000 / 7`, `1 / 3`) sums back to `amountMinor` with `0` drift.
   - Test 6: Exact circular debt (`A->B ₹500`, `B->C ₹500`, `C->A ₹500`) simplifies to `0` transfers; partial circular (`A->B ₹500`, `B->C ₹500`, `C->A ₹200`) simplifies cleanly (`rawTransferCount: 3` → simplified `2` transfers).
   - Test 7: Exact split validation rejects mismatches and accepts exact sums.
   - Test 8: Inserting a stop (`Ajmer`) between two existing stops (`Jaipur -> Pushkar`) updates `orderIndex`, `stopType`, and splits leg modes cleanly without corrupting other legs.
   - Test 9: Changing travel mode between two stops & reordering stops preserves adjacent leg modes.
   - Test 10: Full Section-9 Rajasthan Trip end-to-end verification (total spend, Neha's exact share, live balances sum to `0`, simplified settlement transfers sum accurately).

### Verification Gate
- Run `npm test` (Vitest). **ALL 10+ test cases MUST pass 100% before proceeding to Step 5.**

---

## Step 5: Supabase Schema, Atomic RPCs & Realtime Setup
**Read in `BASE.md`**: Sections 7, 2 (Rule 4).

### Tasks
1. Create `supabase/schema.sql` containing:
   - `CREATE EXTENSION IF NOT EXISTS pgcrypto;`
   - Tables: `trips`, `members`, `stops`, `route_legs`, `expenses`, `expense_splits` with all columns, foreign keys (`ON DELETE CASCADE`), `CHECK` constraints, and `DEFERRABLE INITIALLY DEFERRED` unique constraint on `stops(trip_id, order_index)`.
   - Indexes on `trips(join_code)`, `members(trip_id)`, `stops(trip_id, order_index)`, `route_legs(trip_id)`, `expenses(trip_id, expense_date)`, `expense_splits(expense_id)`.
   - Atomic PL/pgSQL RPCs:
     - `insert_stop_atomic(...)`
     - `reorder_stops_atomic(...)`
     - `delete_stop_atomic(...)`
     - `update_leg_mode_atomic(...)` (checks or updates safely)
     - `upsert_expense_atomic(...)` (validates `sum(splits) = amount_minor` inside transaction)
   - Realtime publication statements adding all 6 tables to `supabase_realtime`.
   - RLS policies allowing collaborative access via anon key cleanly (and granting execute on RPCs to `anon, authenticated`).
2. Double-check `supabase/schema.sql` for idempotency (`CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, safe publication/policy creation).

### Verification Gate
- Review `supabase/schema.sql` carefully against `BASE.md` Section 5 & Section 7 to ensure every column name, enum value, and RPC parameter matches TypeScript callers.

---

## Step 6: Supabase Client, Data Service & Demo Seeder
**Read in `BASE.md`**: Sections 3, 4, 6.2, 7, 9.

### Tasks
1. Create `src/lib/supabase/client.ts`:
   - Initialize browser Supabase client using `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - Export `isSupabaseConfigured(): boolean` so the UI shows a clear setup message (never a raw crash) if env vars are missing.
2. Create `src/lib/supabase/tripService.ts` implementing typed operations:
   - `createTrip({ name, origin, destination, startDate, endDate, baseCurrency, adminName })`: creates trip with unique 8-char join code (e.g., `TRP-4821`), inserts Admin member (`joinedAt = startDate + T00:00:00Z` or `now()`), inserts initial `origin` & `destination` stops and default `'car'` leg.
   - `getTripBundleByJoinCode(joinCode: string): Promise<TripBundle | null>`: fetches `trip`, `members`, `stops` (ordered), `legs`, and `expenses` (with nested `splits`) and maps `snake_case` DB rows to camelCase `TripBundle`.
   - `joinTripAsMember(tripId: string, name: string): Promise<Member>`: inserts new member (`role: 'member'`, `joinedAt: new Date().toISOString()`, `isActive: true`).
   - `markMemberLeft(memberId: string, leftAtIso: string | null)`: marks member inactive/left (`isActive: leftAtIso === null`, `leftAt: leftAtIso`).
   - `updateMemberRole(memberId: string, role: MemberRole)`
   - `insertStopAtomic(...)`, `reorderStopsAtomic(...)`, `deleteStopAtomic(...)`, `updateStopDetails(...)`, `updateLegMode(...)`: wraps Supabase RPCs and translates `CONFLICT_ROUTE_VERSION` into a typed `RouteConflictError`.
   - `upsertExpenseAtomic(...)` & `deleteExpense(expenseId: string)`
   - `setTripStatus(tripId: string, status: TripStatus)`
   - `resetOrLaunchDemoTrip(): Promise<string>` — checks for `join_code = 'RAJ-DEMO'` (or creates/resets it idempotently using `rajasthanSeed.ts`) and returns `'RAJ-DEMO'`.
   - `subscribeToTripChanges(tripId: string, onChange: () => void, onStatusChange: (status: string) => void): () => void` — subscribes to Supabase Realtime `postgres_changes` for `trips`, `members`, `stops`, `route_legs`, `expenses`, `expense_splits` with 150ms debounce and clean unsubscribe on unmount.

### Verification Gate
- Run `npx tsc --noEmit` and `npm test` (must pass with zero errors).

---

## Step 7: API Routes (`/api/health` & `/api/suggestions`) + Deterministic Fallback
**Read in `BASE.md`**: Sections 2 (Rule 5), 3, 4.

### Tasks
1. Create `src/app/api/health/route.ts`:
   - Returns `{ ok: true, supabaseConfigured: boolean, geminiConfigured: boolean, timestamp }`.
2. Create `src/lib/suggestions/fallback.ts`:
   - Rich deterministic travel recommendations for popular Indian & global cities (`Delhi`, `Jaipur`, `Ajmer`, `Pushkar`, `Udaipur`, `Goa`, `Manali`, `Mumbai`, `Bengaluru`, `Rishikesh`, etc.) PLUS smart template fallback for any arbitrary city name, returning `{ placesToVisit: string[], localFood: string[], travelTip: string, source: 'fallback' | 'gemini' }`.
3. Create `src/app/api/suggestions/route.ts`:
   - Accepts `POST { stopName: string, nextStopName?: string, travelMode?: TravelMode }`.
   - If `process.env.GEMINI_API_KEY` is present, calls Gemini REST API with `AbortSignal.timeout(5000)` requesting strict JSON `{ placesToVisit, localFood, travelTip }`.
   - On ANY missing key, timeout, non-200 status, or JSON parse failure, catches safely and returns `getFallbackSuggestions(...)` with HTTP 200 so the UI never breaks.

### Verification Gate
- Run `npx tsc --noEmit` and `npm run lint`.

---

## Step 8: UI Primitives, Root Layout & Landing Page (`/`)
**Read in `BASE.md`**: Sections 1, 2 (Rules 7 & 8), 8.

### Tasks
1. Update `src/app/globals.css` and `src/app/layout.tsx`:
   - Clean Inter/Plus Jakarta Sans typography, Leaflet CSS import, custom toast provider (`src/components/ui/Toast.tsx`).
2. Create `src/components/ui/Modal.tsx` (responsive: centered dialog on desktop, bottom-sheet style on mobile, Escape/backdrop close) and `src/components/ui/StateCards.tsx` (`LoadingSkeleton`, `EmptyState`, `ErrorBanner`).
3. Create `src/components/landing/CreateTripForm.tsx` and `src/components/landing/JoinTripForm.tsx`:
   - Client-side validation (end date >= start date, non-empty origin/destination/name, join code parser that accepts either raw code `RAJ-DEMO` or full pasted invite URL `https://.../trip/RAJ-DEMO`).
4. Build `src/app/page.tsx`:
   - Clean, high-craft hero showcasing TripSplit's 4 pillars (Plan, Collaborate, Track, Settle).
   - Prominent **1-Click "Launch Live Rajasthan Demo"** button (calls `resetOrLaunchDemoTrip()` and navigates to `/trip/RAJ-DEMO`, with option to reset demo data).
   - Clear cards for **Create a Trip** and **Join Existing Trip**.
   - Environment setup banner if `isSupabaseConfigured()` is false, giving friendly setup guidance without crashing.

### Verification Gate
- Run `npm run build` and `npx tsc --noEmit` (must pass).

---

## Step 9: Trip Workspace Shell, Identity Gate, Live Sync & Invite Flows
**Read in `BASE.md`**: Sections 4, 8.

### Tasks
1. Create `src/components/trip/TripHeader.tsx`:
   - Displays Trip Name, Origin → Destination, Dates, Base Currency badge, `ACTIVE` / `CLOSED` pill.
   - Displays **Live Sync Status Pill** (`Live`, `Syncing`, `Offline/Reconnecting`).
   - Buttons: **Invite Friends** (opens `InviteModal`), **Close Trip & Settle** (Admin only when active; or **Reopen Trip** when closed).
2. Create `src/components/trip/InviteModal.tsx`:
   - Displays shareable URL (`${window.location.origin}/trip/${trip.joinCode}`) and large `joinCode` with 1-click Copy buttons + visual confirmation.
3. Create `src/components/trip/MemberJoinGate.tsx`:
   - Checks `localStorage` for `tripsplit_member_${trip.id}`.
   - If absent or invalid, prompts user to **Select existing profile** (great for testing/returning) OR **Join as new member** (enters name, calls `joinTripAsMember`, records `joinedAt`).
4. Create `src/components/trip/RoleSwitcherBar.tsx`:
   - Shown when `trip.isDemo` is true (or collapsed toggle for evaluators): lets evaluator switch current active perspective (`Aman [Admin]`, `Riya`, `Karan`, `Neha [Joined Day 4]`) in 1 click to immediately test Admin vs Member & Late-Joiner UX!
5. Create `src/app/trip/[joinCode]/page.tsx`:
   - Loads `TripBundle`, wires `subscribeToTripChanges` for real-time updates, renders desktop top tabs + mobile fixed bottom tab bar (`Route`, `Expenses`, `Balances`, `Members`, plus `Settlement` when closed or previewed) and mobile sticky `+ Add Expense` button.

### Verification Gate
- Run `npx tsc --noEmit` and `npm run build` (must pass).

---

## Step 10: Multi-Stop Route Planner, Atomic Edits, Map & Stop Suggestions
**Read in `BASE.md`**: Sections 4, 6.3, 7, 8.

### Tasks
1. Create `src/components/trip/StopModal.tsx`:
   - Supports **Add at end**, **Insert between two stops (`insertAfterIndex`)**, and **Edit existing stop**.
   - When inserting between two stops, lets user pick `Travel Mode (Before)` and `Travel Mode (After)` right inside the modal!
   - Fields: `name`, `arrivalAt`, `departureAt`, `durationText`, `notes`.
   - Best-effort geocoding via OpenStreetMap Nominatim on save (1500ms timeout, silently stores `null` lat/lng if offline/rate-limited so saving never fails!).
2. Create `src/components/trip/StopSuggestionsDrawer.tsx`:
   - Calls `/api/suggestions` and displays Places to Visit, Local Food, and Travel Tip with a badge indicating `AI Suggested` or `Curated Guide`.
3. Create `src/components/trip/RouteMap.tsx`:
   - Dynamically imported (`ssr: false`) Leaflet map plotting geocoded stops with numbered markers and color-coded polyline legs by `travelMode`, with graceful fallback banner if stops lack coordinates.
4. Create `src/components/trip/RouteTab.tsx`:
   - Vertical route timeline with Move Up / Move Down reorder buttons (using `reorderStopsAtomic`), Edit, Delete, Suggestions button, and a `+ Insert Stop Here` trigger between every consecutive pair of stops.
   - Between every two stops: interactive **Travel Mode Selector** (`car`, `bus`, `train`, `flight`, `bike`, `walk`) persisting immediately via `updateLegMode`.
   - Handles `RouteConflictError` gracefully: shows toast *"Route was updated by a teammate — refreshed to latest order"* and reloads `TripBundle`.

### Verification Gate
- Run `npx tsc --noEmit` and `npm run build` (must pass).

---

## Step 11: Expense Tracking, Late-Joiner Rules & Live Balances/Audit
**Read in `BASE.md`**: Sections 6.2, 8.

### Tasks
1. Create `src/components/trip/ExpenseModal.tsx`:
   - Quick-add/edit expense form: `title`, `amount` (decimal input converted via `toMinor`), `category` chips (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), `expenseDate` (date picker normalized with `normalizeExpenseDateIso`), `paidByMemberId`, `isFixedUpfront` checkbox, and `splitType` toggle (`Equal` vs `Exact`).
   - **Automatic Late-Joiner / Early-Exit Filtering**:
     - Whenever `expenseDate` changes, recomputes `isMemberEligibleForExpense(member, normalizedDate)`.
     - Eligible members are checked by default; late joiners / early leavers are unchecked and clearly badged (`Joined later` / `Left earlier`).
     - If current user is `admin`, show an explicit **"Admin Override (Include)"** toggle on excluded members (`isAdminOverride: true`).
   - **Live Split Preview**:
     - `Equal`: shows exact per-person share (`₹333.34` / `₹333.33`) using `allocateEqualSplit`.
     - `Exact`: shows editable per-person inputs and live remaining counter (`Remaining: ₹0.00` green when valid, red otherwise; blocks save if mismatch).
2. Create `src/components/trip/ExpensesTab.tsx`:
   - Category & member filter chips, search box, empty state, and expense cards showing who paid, date, split summary, `Fixed Upfront` badge, and `Admin Override` badge if applicable.
   - Edit & Delete expense actions (with confirmation).
3. Create `src/components/trip/BalancesTab.tsx`:
   - Live net balance cards per member (`+₹X is owed` in emerald, `-₹Y owes` in rose, `Settled` in slate).
   - Paid vs Consumed mini-bar per member.
   - Clicking any member opens an **Audit Drawer** powered by `computeMemberAudit` showing every expense and why they were included or excluded!

### Verification Gate
- Run `npx tsc --noEmit`, `npm test`, and `npm run build` (must pass).

---

## Step 12: Members Management & End-of-Trip Analytics + Settlement Dashboard
**Read in `BASE.md`**: Sections 4.5, 6.2, 8.

### Tasks
1. Create `src/components/trip/MembersTab.tsx`:
   - Lists all members with `Admin` / `Member` badges, `Active` / `Left on <date>` status, and `Joined on <date>`.
   - Admin controls:
     - **Mark as Left / Inactive** (sets `leftAt = now()` or chosen exit timestamp, preventing charges on future expenses).
     - **Reactivate / Rejoin** or **Promote/Demote Role** (guarding against removing the last Admin!).
2. Create `src/components/trip/SettlementDashboard.tsx`:
   - Accessible prominently when `trip.status === 'closed'`, plus a **"Preview Live Settlement"** tab/button while active.
   - Displays all 5 required Section-4.5 outputs:
     1. **Total Trip Cost & Per-Person Spend** KPI cards.
     2. **Category-Wise Breakdown** (`recharts` Donut/Bar chart + exact table).
     3. **Day-Wise Spending Trend** (`recharts` Area/Bar chart).
     4. **Paid vs. Actual Consumed** (`recharts` Grouped Bar chart + exact difference table).
     5. **Minimal Settlement Plan**: lists `From -> To: Amount` cards + **Debt Simplification Badge** (*"Simplified from X raw pairwise debts to Y transfers"*) + **Copy Settlement Summary** button (formats a clean WhatsApp/text summary).

### Verification Gate
- Run `npx tsc --noEmit`, `npm test`, and `npm run build` (must pass).

---

## Step 13: Adversarial QA Pass, Mobile Polish & `README.md`
**Read in `BASE.md`**: Sections 2, 8, 9, 10.

### Tasks
1. **Self-Audit All 9 Section-5 Edge Cases** across UI + DB + Finance Engine:
   - Check that closing a trip disables/guards casual edits unless Admin reopens, while keeping settlement read-only & shareable.
   - Check `375px` mobile viewport on every tab (`Route`, `Expenses`, `Balances`, `Members`, `Settlement`, `Landing`) — fix any horizontal overflow or clipped labels.
   - Check loading skeletons, empty states (0 expenses, 0 extra stops), and error banners (invalid join code, network error).
2. Run `npm test`, `npm run lint`, and `npm run build` to confirm 100% green status after all polish edits.
3. Write a comprehensive `README.md` covering every item in `BASE.md` Section 10:
   - Overview, Live URL placeholder, Core Features, Extra Features list (Interactive Map, Smart Stop Suggestions, Before-vs-After Debt Simplification Proof, Member Audit Drawer, 1-Click Copy Summary, Evaluator Role Switcher), Tech Stack, Setup Instructions, `.env.example` documentation, Detailed explanation of Late-Joiner/Early-Exit + Minor-Unit Rounding + Debt Simplification algorithms, Section-5 Edge Cases table, and Screenshots placeholder section.

### Verification Gate
- Run `npm test && npm run lint && npm run build` (all 3 MUST exit with code `0`).

---

## Step 14: Live Deployment & Multi-Tab Evaluator Verification
**Read in `BASE.md`**: Sections 1, 3, 10.

### Tasks
1. Ensure user has executed `supabase/schema.sql` in their Supabase SQL Editor and configured `.env.local` locally + Environment Variables in Vercel (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, optional `GEMINI_API_KEY`).
2. Verify `git status` shows zero secrets (`.env.local` is NOT tracked) and push clean code to GitHub.
3. Deploy to **Vercel** (production URL).
4. Execute **Live Multi-Tab Smoke Test** on the deployed public URL:
   - Launch `RAJ-DEMO` from `/` in Tab 1 (Admin `Aman`) and open `/trip/RAJ-DEMO` in Tab 2 (Member `Neha`).
   - Verify live sync: insert a stop between two stops in Tab 1 → confirm Tab 2 updates automatically.
   - Verify travel mode change persists on refresh.
   - Add an expense dated Day 2 → confirm `Neha` (Day 4 joiner) is excluded by default.
   - Mark a member as left → add Day 6 expense → confirm excluded.
   - Close the trip → verify total spend, charts, paid-vs-consumed, and minimal settlement render accurately.
5. Capture screenshots of the live deployed app, add them to `README.md` with the live URL, and push the final commit.

### Verification Gate
- Public Vercel URL returns HTTP 200, loads `RAJ-DEMO` in 1 click, passes all live Section-5 scenarios, and GitHub repo contains complete source, `.env.example`, and `README.md`.
