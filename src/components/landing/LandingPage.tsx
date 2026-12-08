import { useState } from 'react';
import { ArrowRight, Lock, Play, UserCheck } from 'lucide-react';
import { CreateTripForm } from './CreateTripForm';
import { JoinTripForm } from './JoinTripForm';
import { DemoKickoffModal } from './DemoKickoffModal';
import { launchOrResetDemoTrip } from '../../lib/api/tripService';
import { useAuth } from '../../lib/auth/AuthContext';
import { useToast } from '../ui/Toast';
import { ThemeToggle } from '../ui/ThemeToggle';

interface LandingPageProps {
  onNavigateTrip: (joinCode: string, inviteToken?: string | null) => void;
}

export function LandingPage({ onNavigateTrip }: LandingPageProps) {
  const { openAuthModal } = useAuth();
  const { showToast } = useToast();
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoVideoOpen, setDemoVideoOpen] = useState(false);

  const handleLaunchDemo = async () => {
    setLaunchingDemo(true);
    try {
      const { joinCode, bundle } = await launchOrResetDemoTrip(false);
      // Pre-select Aman (Admin) for zero-friction demo entry unless already chosen
      const storageKey = `tripsplit_member_${bundle.trip.id}`;
      if (!localStorage.getItem(storageKey)) {
        const admin = bundle.members.find((m) => m.role === 'admin');
        if (admin) {
          localStorage.setItem(storageKey, admin.id);
        }
      }
      setDemoVideoOpen(false);
      onNavigateTrip(joinCode);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open demo trip.', 'error');
    } finally {
      setLaunchingDemo(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-black text-[#0F172A] dark:text-neutral-100 flex flex-col transition-colors duration-150">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-black/90 backdrop-blur-sm border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="/"
            onClick={(e) => e.preventDefault()}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-neutral-50 whitespace-nowrap shrink-0"
          >
            TripSplit
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-neutral-400">
            <a href="#pillars" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0">
              How it works
            </a>
            <a href="#workspace-forms" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0">
              Quick guest trip
            </a>
            <a href="#workspace-forms" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0">
              Join invite
            </a>
            <a href="#demo-preview" className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0">
              Rajasthan demo
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => openAuthModal({ mode: 'login' })}
              className="px-3 sm:px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setDemoVideoOpen(true)}
              disabled={launchingDemo}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              {launchingDemo ? 'Opening...' : 'Try Demo'}
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-10 sm:pt-16 sm:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <h1
                className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-neutral-50 leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Plan multi-stop group trips and settle every rupee fairly.
              </h1>
              <p className="mt-4 text-base text-slate-600 dark:text-neutral-400 max-w-xl leading-relaxed">
                Build shared itineraries with distinct travel modes between every stop, track group expenses with automatic late-joiner and early-exit rules, and keep account trips private with revocable invite links.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDemoVideoOpen(true)}
                  disabled={launchingDemo}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  {launchingDemo ? 'Launching Rajasthan Trip...' : 'Watch & Try Rajasthan Demo'}
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => openAuthModal({ mode: 'signup' })}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-slate-800 dark:text-neutral-100 bg-white dark:bg-neutral-950 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-900 rounded-lg transition-colors whitespace-nowrap"
                >
                  <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  Create free account
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-neutral-400">
                <span>No signup required to try or join</span>
                <span aria-hidden="true">·</span>
                <span>Private trips &amp; revocable links with an account</span>
                <span aria-hidden="true">·</span>
                <span>Demo code: <span className="font-mono-num text-slate-800 dark:text-neutral-200 font-medium">RAJ-DEMO</span></span>
              </div>
            </div>

            {/* Right: Live Rajasthan Scenario Snapshot (Authentic Domain Proof) */}
            <div
              id="demo-preview"
              className="lg:col-span-5 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-neutral-400 pb-4 border-b border-slate-200 dark:border-neutral-800">
                  <span className="font-medium text-slate-900 dark:text-neutral-100 text-sm">Rajasthan Trip</span>
                  <span className="font-mono-num">6 days · INR</span>
                </div>

                {/* Compact Route Preview */}
                <div className="py-4 border-b border-slate-200 dark:border-neutral-800">
                  <p className="text-xs font-medium text-slate-500 dark:text-neutral-400 mb-2.5">Shared route &amp; modes</p>
                  <ol className="space-y-2 text-sm">
                    <li className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-neutral-100">1. Delhi → Jaipur</span>
                      <span className="text-xs text-slate-500 dark:text-neutral-400 shrink-0">Train · 2 nights</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-neutral-100">2. Jaipur → Ajmer → Pushkar</span>
                      <span className="text-xs text-slate-500 dark:text-neutral-400 shrink-0">Car · Day 3 stop added</span>
                    </li>
                    <li className="flex items-center justify-between gap-2">
                      <span className="font-medium text-slate-900 dark:text-neutral-100">3. Pushkar → Udaipur</span>
                      <span className="text-xs text-slate-500 dark:text-neutral-400 shrink-0">Bus · 2 days</span>
                    </li>
                  </ol>
                </div>

                {/* Live Math Proof */}
                <div className="pt-4 space-y-2.5 text-sm">
                  <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">Deterministic split sample</p>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-neutral-400">Total trip spend</span>
                    <span className="font-mono-num font-semibold text-slate-900 dark:text-neutral-100">₹13,600</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-neutral-400">Neha (joined Day 4)</span>
                    <span className="font-mono-num font-medium text-rose-700 dark:text-rose-400">-₹300 owes</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-neutral-400">Day 1 hotel &amp; Day 2 dinner</span>
                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">Auto-excluded for Neha</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-neutral-400">₹1,000 boat ride ÷ 3</span>
                    <span className="font-mono-num text-xs text-slate-700 dark:text-neutral-300">₹333.34 + ₹333.33 + ₹333.33</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLaunchDemo}
                className="mt-6 w-full py-2.5 px-4 text-sm font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-transparent dark:border-indigo-800/60 rounded-lg transition-colors whitespace-nowrap"
              >
                Open RAJ-DEMO workspace
              </button>
            </div>
          </div>
        </section>

        {/* Create & Join Side-by-Side Section (No-Signup Quick Guest Mode) */}
        <section id="workspace-forms" className="max-w-6xl mx-auto px-4 sm:px-6 pb-14">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500 dark:text-neutral-400">
              No-signup guest mode — start immediately, or{' '}
              <button
                type="button"
                onClick={() => openAuthModal({ mode: 'signup' })}
                className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
              >
                sign in for private trips &amp; your personal dashboard
              </button>
              .
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">Create a quick guest trip</h2>
                <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1">
                  Start right away without creating an account. Want private member-only access?{' '}
                  <button
                    type="button"
                    onClick={() => openAuthModal({ mode: 'login' })}
                    className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                  >
                    Sign in first
                  </button>
                  .
                </p>
              </div>
              <CreateTripForm
                visibility="guest"
                onCreated={(joinCode, tripId, adminMemberId) => {
                  localStorage.setItem(`tripsplit_member_${tripId}`, adminMemberId);
                  showToast(`Guest trip created! Share code ${joinCode} with your group.`, 'success');
                  onNavigateTrip(joinCode);
                }}
              />
            </div>

            <div className="lg:col-span-5 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-7">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">Join an existing trip</h2>
                <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1">
                  Paste a friend’s private invite link or a guest join code to open the shared workspace.
                </p>
              </div>
              <JoinTripForm onJoined={(joinCode, inviteToken) => onNavigateTrip(joinCode, inviteToken)} />

              <div className="mt-8 pt-6 border-t border-slate-200 dark:border-neutral-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                  Privacy for real trips
                </h3>
                <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                  Signed-in trips stay private to invited members, let Trip Admins pause or regenerate invite links anytime, and still allow friends to join without signing up.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Four Core Pillars */}
        <section id="pillars" className="border-t border-slate-200 dark:border-neutral-800 bg-white dark:bg-neutral-950/60">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14">
            <h2 className="text-xl font-semibold text-slate-900 dark:text-neutral-100">Built for real group travel</h2>
            <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1 max-w-2xl">
              Every rule is deterministic integer math in minor units—never floating-point drift, never AI-guessed totals.
            </p>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              <div>
                <p className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">01</p>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-neutral-100">Multi-stop route planning</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                  Insert any city, town, or landmark between legs, reorder safely with version locks, set travel modes per leg, and view the interactive Google Map.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">02</p>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-neutral-100">Late-joiner &amp; early-exit rules</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                  Join timestamps and exit dates automatically filter expense participants, with explicit Admin Overrides logged visibly in the audit ledger.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">03</p>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-neutral-100">Zero-drift exact splitting</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                  Supports equal splits, exact custom amounts, partial groups, and fixed upfront bookings. Remainder paise/cents allocate deterministically.
                </p>
              </div>
              <div>
                <p className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">04</p>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-neutral-100">Minimal debt settlement</h3>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                  Eliminates circular A → B → C → A debts into the fewest possible transfers alongside category, day-wise, and paid-vs-consumed charts.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-neutral-800 bg-[#F8FAFC] dark:bg-black">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-neutral-400">
          <span>TripSplit — Collaborative Multi-Stop Trip Planner &amp; Expense Settlement</span>
          <span>Deterministic minor-unit finance engine · Real-time WebSocket sync</span>
        </div>
      </footer>

      <DemoKickoffModal
        open={demoVideoOpen}
        onClose={() => setDemoVideoOpen(false)}
        onEnterDemo={handleLaunchDemo}
        launchingDemo={launchingDemo}
        mode="kickoff"
      />
    </div>
  );
}
