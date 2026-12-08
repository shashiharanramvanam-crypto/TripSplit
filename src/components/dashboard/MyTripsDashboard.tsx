import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Lock, LogOut, Plus, Compass, Users } from 'lucide-react';
import { useAuth } from '../../lib/auth/AuthContext';
import { useToast } from '../ui/Toast';
import { ThemeToggle } from '../ui/ThemeToggle';
import { CreateTripForm } from '../landing/CreateTripForm';
import { JoinTripForm } from '../landing/JoinTripForm';
import { DemoKickoffModal } from '../landing/DemoKickoffModal';
import { fetchMyTrips, launchOrResetDemoTrip } from '../../lib/api/tripService';
import type { MyTripSummary } from '../../types/trip';

interface MyTripsDashboardProps {
  onNavigateTrip: (joinCode: string, inviteToken?: string | null) => void;
}

type StatusFilter = 'all' | 'active' | 'closed';

export function MyTripsDashboard({ onNavigateTrip }: MyTripsDashboardProps) {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();

  const [trips, setTrips] = useState<MyTripSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [launchingDemo, setLaunchingDemo] = useState(false);
  const [demoVideoOpen, setDemoVideoOpen] = useState(false);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMyTrips();
      setTrips(list);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load your trips.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadTrips();
  }, [loadTrips]);

  const filteredTrips = useMemo(() => {
    if (filter === 'all') return trips;
    return trips.filter((t) => t.status === filter);
  }, [trips, filter]);

  const activeCount = trips.filter((t) => t.status === 'active').length;
  const closedCount = trips.filter((t) => t.status === 'closed').length;
  const adminCount = trips.filter((t) => t.role === 'admin').length;

  const handleLaunchDemo = async () => {
    setLaunchingDemo(true);
    try {
      const { joinCode } = await launchOrResetDemoTrip(false);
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
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-neutral-50 whitespace-nowrap shrink-0">
            TripSplit
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-neutral-400">
            <a
              href="#my-trips-list"
              className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
            >
              My trips
            </a>
            <a
              href="#dashboard-forms"
              className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
            >
              Create trip
            </a>
            <a
              href="#dashboard-forms"
              className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
            >
              Join invite
            </a>
            <button
              type="button"
              onClick={() => setDemoVideoOpen(true)}
              disabled={launchingDemo}
              className="hover:text-slate-900 dark:hover:text-neutral-100 transition-colors whitespace-nowrap shrink-0"
            >
              Rajasthan demo
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <ThemeToggle />
            <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-neutral-300 truncate max-w-[140px]">
              {user?.displayName}
            </span>
            <button
              type="button"
              onClick={() => {
                signOut();
                showToast('Signed out cleanly.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8 focus:outline-none">
        {/* Welcome & Metrics Strip */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-slate-200 dark:border-neutral-800">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-neutral-50">
              Welcome back, {user?.displayName}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
              Trips created here are private to your group by default with revocable invite links.
            </p>
          </div>

          <div className="flex items-center gap-6 text-xs">
            <div>
              <p className="text-slate-500 dark:text-neutral-400">Active trips</p>
              <p className="mt-0.5 text-xl font-bold font-mono-num text-slate-900 dark:text-neutral-50">
                {activeCount}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-neutral-800" aria-hidden="true" />
            <div>
              <p className="text-slate-500 dark:text-neutral-400">Settled</p>
              <p className="mt-0.5 text-xl font-bold font-mono-num text-slate-900 dark:text-neutral-50">
                {closedCount}
              </p>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:bg-neutral-800" aria-hidden="true" />
            <div>
              <p className="text-slate-500 dark:text-neutral-400">You manage</p>
              <p className="mt-0.5 text-xl font-bold font-mono-num text-slate-900 dark:text-neutral-50">
                {adminCount}
              </p>
            </div>
          </div>
        </section>

        {/* My Trips List */}
        <section id="my-trips-list" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
              Your private &amp; joined trips
            </h2>

            <div
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-lg"
              role="group"
              aria-label="Filter trips by status"
            >
              {(['all', 'active', 'closed'] as StatusFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                    filter === key
                      ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-200'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl overflow-hidden">
            {loading ? (
              <div className="divide-y divide-slate-200 dark:divide-neutral-800">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="p-5 animate-pulse space-y-2">
                    <div className="h-4 w-48 bg-slate-200 dark:bg-neutral-900 rounded" />
                    <div className="h-3 w-72 bg-slate-100 dark:bg-neutral-900/70 rounded" />
                  </div>
                ))}
              </div>
            ) : filteredTrips.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <Compass className="w-7 h-7 text-slate-400 dark:text-neutral-600 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-slate-800 dark:text-neutral-200">
                    {filter === 'all'
                      ? 'No trips in your account yet'
                      : `No ${filter} trips found`}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 max-w-md mx-auto">
                    Create a private trip below to get a revocable invite link for your group, or paste an invite link from a friend.
                  </p>
                </div>
                <div className="pt-1 flex items-center justify-center gap-3">
                  <a
                    href="#dashboard-forms"
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create private trip
                  </a>
                  <button
                    type="button"
                    onClick={handleLaunchDemo}
                    className="px-4 py-2 text-xs font-medium text-slate-700 dark:text-neutral-200 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-900 rounded-lg transition-colors"
                  >
                    Open RAJ-DEMO
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-neutral-800" data-testid="my-trips-list">
                {filteredTrips.map((t) => (
                  <li
                    key={t.id}
                    className="px-5 py-4 hover:bg-slate-50/70 dark:hover:bg-neutral-900/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 truncate">
                          {t.name}
                        </h3>
                        <span className="text-xs font-mono-num text-slate-400 dark:text-neutral-500">
                          {t.joinCode}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        <span>
                          {t.origin} → {t.destination}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {t.startDate} to {t.endDate}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Lock className="w-3 h-3 text-slate-400 dark:text-neutral-500" aria-hidden="true" />
                          {t.visibility === 'private' ? 'Private' : 'Guest'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{t.role === 'admin' ? 'Trip Admin' : 'Member'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          {t.memberCount}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            t.status === 'active'
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-slate-500 dark:text-neutral-500'
                          }
                        >
                          {t.status === 'active' ? 'Active' : 'Settled'}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onNavigateTrip(t.joinCode)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 border border-indigo-200/70 dark:border-indigo-900/70 rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Open workspace
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Create Private Trip + Join Invite Grid */}
        <section id="dashboard-forms" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Create a private trip
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                Only invited members can view routes and expenses. You can pause or regenerate the invite link anytime.
              </p>
            </div>
            <CreateTripForm
              defaultAdminName={user?.displayName ?? ''}
              visibility="private"
              onCreated={(joinCode) => {
                onNavigateTrip(joinCode);
              }}
            />
          </div>

          <div className="lg:col-span-5 bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100">
                Join via invite link or code
              </h2>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                Paste a friend’s revocable invite link to join directly with your {user?.displayName} account.
              </p>
            </div>
            <JoinTripForm
              onJoined={(joinCode, inviteToken) => onNavigateTrip(joinCode, inviteToken)}
            />
          </div>
        </section>
      </main>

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
