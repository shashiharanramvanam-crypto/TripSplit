import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Receipt,
  Scale,
  Users,
  PieChart,
  Plus,
  Lock,
  ArrowRight,
  ChevronLeft,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { TripHeader } from './TripHeader';
import { InviteModal } from './InviteModal';
import { MemberJoinGate } from './MemberJoinGate';
import { RoleSwitcherBar } from './RoleSwitcherBar';
import { RouteTab } from './RouteTab';
import { ExpensesTab } from './ExpensesTab';
import { ExpenseModal } from './ExpenseModal';
import { BalancesTab } from './BalancesTab';
import { MembersTab } from './MembersTab';
import { SettlementDashboard } from './SettlementDashboard';
import { DemoKickoffModal } from '../landing/DemoKickoffModal';
import { LoadingSkeleton, ErrorBanner } from '../ui/StateCards';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../lib/auth/AuthContext';
import {
  ApiError,
  claimGuestMemberProfile,
  deleteExpense,
  getTripOrPreviewByJoinCode,
  joinTripAsMember,
  launchOrResetDemoTrip,
  setTripStatus,
  subscribeToTripChanges,
  upsertExpenseAtomic,
  type SyncStatus,
} from '../../lib/api/tripService';
import type { Expense, TripBundle, TripInvitePreview } from '../../types/trip';

type TabKey = 'route' | 'expenses' | 'balances' | 'members' | 'settlement';

interface TripWorkspaceProps {
  joinCode: string;
  inviteToken?: string | null;
  onGoHome: () => void;
}

export function TripWorkspace({ joinCode, inviteToken, onGoHome }: TripWorkspaceProps) {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [invitePreview, setInvitePreview] = useState<TripInvitePreview | null>(null);
  const [accessDenied, setAccessDenied] = useState<{ code: string; message: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('route');
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [joinGateOpen, setJoinGateOpen] = useState(false);

  const [guestJoinName, setGuestJoinName] = useState('');
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [joinInviteError, setJoinInviteError] = useState<string | null>(null);
  const [claimingGuest, setClaimingGuest] = useState(false);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [activeConnections, setActiveConnections] = useState(1);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [demoGuideOpen, setDemoGuideOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const skipNextAutoReloadRef = useRef(false);

  const stripInviteQueryParam = useCallback((code: string) => {
    if (typeof window !== 'undefined' && window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', `/trip/${encodeURIComponent(code)}`);
    }
  }, []);

  const loadBundle = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
        setAccessDenied(null);
      }
      try {
        const result = await getTripOrPreviewByJoinCode(joinCode, inviteToken);
        if (result.kind === 'preview') {
          setBundle(null);
          setInvitePreview(result.preview);
          setAccessDenied(null);
          setCurrentMemberId(null);
          setJoinGateOpen(false);
          return;
        }

        const fetched = result.bundle;
        setBundle(fetched);
        setInvitePreview(null);
        setAccessDenied(null);

        const key = `tripsplit_member_${fetched.trip.id}`;

        if (fetched.trip.visibility === 'private') {
          // Strict server-verified member resolution on private trips (no RoleSwitcher spoofing)
          const accountMember = user
            ? fetched.members.find((m) => m.userId === user.id)
            : undefined;
          if (accountMember) {
            setCurrentMemberId(accountMember.id);
            localStorage.setItem(key, accountMember.id);
          } else {
            const savedId = localStorage.getItem(key);
            const validSaved = fetched.members.find((m) => m.id === savedId);
            setCurrentMemberId(validSaved ? validSaved.id : null);
          }
          setJoinGateOpen(false);
          stripInviteQueryParam(fetched.trip.joinCode);
          return;
        }

        // Guest & Demo trips keep zero-friction local member selection + Role Switcher
        const savedId = localStorage.getItem(key);
        const validSaved = fetched.members.find((m) => m.id === savedId);
        if (validSaved) {
          setCurrentMemberId(validSaved.id);
          setJoinGateOpen(false);
        } else if (user) {
          const accountMember = fetched.members.find((m) => m.userId === user.id);
          if (accountMember) {
            localStorage.setItem(key, accountMember.id);
            setCurrentMemberId(accountMember.id);
            setJoinGateOpen(false);
          } else if (fetched.trip.isDemo && fetched.members[0]) {
            const admin = fetched.members.find((m) => m.role === 'admin') ?? fetched.members[0];
            localStorage.setItem(key, admin.id);
            setCurrentMemberId(admin.id);
            setJoinGateOpen(false);
          } else {
            setCurrentMemberId(null);
            setJoinGateOpen(true);
          }
        } else if (fetched.trip.isDemo && fetched.members[0]) {
          const admin = fetched.members.find((m) => m.role === 'admin') ?? fetched.members[0];
          localStorage.setItem(key, admin.id);
          setCurrentMemberId(admin.id);
          setJoinGateOpen(false);
        } else {
          setCurrentMemberId(null);
          setJoinGateOpen(true);
        }
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.status === 403 || err.code === 'PRIVATE_TRIP' || err.code === 'INVITE_REVOKED')
        ) {
          setBundle(null);
          setInvitePreview(null);
          setAccessDenied({
            code: err.code || 'PRIVATE_TRIP',
            message: err.message,
          });
        } else if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load trip.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [joinCode, inviteToken, user, stripInviteQueryParam]
  );

  useEffect(() => {
    if (skipNextAutoReloadRef.current) {
      skipNextAutoReloadRef.current = false;
      return;
    }
    loadBundle(false);
  }, [loadBundle]);

  // Subscribe to real-time WebSocket updates only when full trip access is granted
  const loadedJoinCode = bundle?.trip.joinCode ?? null;
  useEffect(() => {
    if (!loadedJoinCode) return;
    const unsubscribe = subscribeToTripChanges(
      loadedJoinCode,
      () => {
        loadBundle(true);
      },
      (status, connections) => {
        setSyncStatus(status);
        if (typeof connections === 'number') {
          setActiveConnections(connections);
        }
      }
    );
    return unsubscribe;
  }, [loadedJoinCode, loadBundle]);

  const currentMember = bundle?.members.find((m) => m.id === currentMemberId) ?? null;

  const handleSelectMember = (memberId: string) => {
    if (!bundle || bundle.trip.visibility === 'private') return;
    localStorage.setItem(`tripsplit_member_${bundle.trip.id}`, memberId);
    setCurrentMemberId(memberId);
    setJoinGateOpen(false);
  };

  const handleJoinAsNew = async (name: string) => {
    if (!bundle) return;
    const { bundle: updated, member } = await joinTripAsMember(
      bundle.trip.id,
      name,
      undefined,
      inviteToken
    );
    localStorage.setItem(`tripsplit_member_${updated.trip.id}`, member.id);
    setBundle(updated);
    setCurrentMemberId(member.id);
    setJoinGateOpen(false);
    showToast(`Welcome, ${member.name}! Your join timestamp has been recorded.`, 'success');
  };

  const handleCompleteInviteJoin = async (displayName: string, preview: TripInvitePreview) => {
    setJoinInviteError(null);
    const trimmed = displayName.trim();
    if (!trimmed) {
      setJoinInviteError('Please enter your display name to join this trip.');
      return;
    }
    setJoiningInvite(true);
    try {
      const { bundle: updated, member } = await joinTripAsMember(
        preview.trip.id,
        trimmed,
        undefined,
        preview.inviteToken
      );
      localStorage.setItem(`tripsplit_member_${updated.trip.id}`, member.id);
      setBundle(updated);
      setInvitePreview(null);
      setCurrentMemberId(member.id);
      stripInviteQueryParam(updated.trip.joinCode);
      showToast(`Joined ${updated.trip.name} as ${member.name}.`, 'success');
    } catch (err) {
      setJoinInviteError(err instanceof Error ? err.message : 'Unable to join this trip.');
    } finally {
      setJoiningInvite(false);
    }
  };

  const handleClaimGuestProfile = async (tripId: string, memberId: string) => {
    setClaimingGuest(true);
    try {
      const updated = await claimGuestMemberProfile(tripId, memberId);
      setBundle(updated);
      showToast('Trip saved to your account! You can now open it anytime from My Trips.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to link guest profile.', 'error');
    } finally {
      setClaimingGuest(false);
    }
  };

  const handleToggleTripStatus = async () => {
    if (!bundle) return;
    const nextStatus = bundle.trip.status === 'closed' ? 'active' : 'closed';
    setTogglingStatus(true);
    try {
      const updated = await setTripStatus(bundle.trip.id, nextStatus);
      setBundle(updated);
      if (nextStatus === 'closed') {
        setActiveTab('settlement');
        showToast('Trip closed. Final settlement dashboard generated.', 'success');
      } else {
        showToast('Trip reopened for editing.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update trip status.', 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleResetDemo = async () => {
    setResettingDemo(true);
    try {
      const { bundle: fresh } = await launchOrResetDemoTrip(true);
      setBundle(fresh);
      const admin = fresh.members.find((m) => m.role === 'admin') ?? fresh.members[0];
      if (admin) {
        localStorage.setItem(`tripsplit_member_${fresh.trip.id}`, admin.id);
        setCurrentMemberId(admin.id);
      }
      setActiveTab('route');
      showToast('Demo trip reset to initial Rajasthan Trip scenario.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reset demo.', 'error');
    } finally {
      setResettingDemo(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <LoadingSkeleton rows={5} />
        </div>
      </div>
    );
  }

  // Safe Invite Preview Screen (Non-member holding a valid active ?invite= token)
  if (invitePreview) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black text-slate-900 dark:text-neutral-100 flex flex-col">
        <header className="bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
              {isAuthenticated ? 'My Trips' : 'TripSplit'}
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Private trip invitation
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-neutral-50">
                {invitePreview.trip.name}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-neutral-400">
                <span>
                  {invitePreview.trip.origin} → {invitePreview.trip.destination}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {invitePreview.trip.startDate} to {invitePreview.trip.endDate}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {invitePreview.trip.memberCount}{' '}
                  {invitePreview.trip.memberCount === 1 ? 'traveler' : 'travelers'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1">
                Route details and group expenses stay private until you join. Your join timestamp is recorded automatically so earlier expenses are excluded.
              </p>
            </div>

            {joinInviteError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2"
              >
                {joinInviteError}
              </p>
            )}

            {isAuthenticated && user ? (
              <div className="space-y-3">
                <button
                  type="button"
                  disabled={joiningInvite}
                  onClick={() => handleCompleteInviteJoin(user.displayName, invitePreview)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
                >
                  <UserCheck className="w-4 h-4" aria-hidden="true" />
                  {joiningInvite ? 'Joining trip...' : `Join trip as ${user.displayName}`}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <p className="text-xs text-center text-slate-500 dark:text-neutral-400">
                  This trip will appear automatically in your My Trips dashboard.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      openAuthModal({
                        mode: 'signup',
                        message: `Create an account or sign in to join "${invitePreview.trip.name}" and keep it saved in My Trips.`,
                        onSuccess: (signedInUser) => {
                          skipNextAutoReloadRef.current = true;
                          handleCompleteInviteJoin(signedInUser.displayName, invitePreview);
                        },
                      })
                    }
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                  >
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                    Sign in or create account to join
                  </button>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 text-center">
                    Recommended to access this private trip across devices.
                  </p>
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-slate-200 dark:border-neutral-800" />
                  <span className="shrink mx-3 text-xs text-slate-400 dark:text-neutral-500">
                    or continue without signup
                  </span>
                  <div className="flex-grow border-t border-slate-200 dark:border-neutral-800" />
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCompleteInviteJoin(guestJoinName, invitePreview);
                  }}
                  noValidate
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="invite-guest-name"
                      className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5"
                    >
                      Join as guest (no account needed)
                    </label>
                    <input
                      id="invite-guest-name"
                      type="text"
                      value={guestJoinName}
                      onChange={(e) => setGuestJoinName(e.target.value)}
                      placeholder="Enter your name (e.g., Kabir)"
                      className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={joiningInvite}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-neutral-100 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    {joiningInvite ? 'Joining as guest...' : 'Join trip as guest'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // Private Trip 403 Access Gate (Zero route/expense/member data exposed)
  if (accessDenied) {
    const isRevoked = accessDenied.code === 'INVITE_REVOKED';
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black text-slate-900 dark:text-neutral-100 flex flex-col">
        <header className="bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ChevronLeft className="w-4 h-4" />
              {isAuthenticated ? 'My Trips' : 'TripSplit'}
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div
            className="w-full max-w-md bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 text-center space-y-5"
            data-testid="private-trip-gate"
          >
            <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 mx-auto flex items-center justify-center">
              <Lock className="w-5 h-5 text-slate-700 dark:text-neutral-300" aria-hidden="true" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-slate-900 dark:text-neutral-50">
                {isRevoked ? 'Invite link is no longer active' : 'This trip is private'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-neutral-400 leading-relaxed">
                {accessDenied.message}
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              {!isAuthenticated ? (
                <button
                  type="button"
                  onClick={() =>
                    openAuthModal({
                      mode: 'login',
                      message: 'Sign in with an account that is already a member of this private trip.',
                    })
                  }
                  className="w-full px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                >
                  Sign in with invited account
                </button>
              ) : (
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  Signed in as <span className="font-medium text-slate-700 dark:text-neutral-300">{user?.email}</span>
                </p>
              )}

              <button
                type="button"
                onClick={onGoHome}
                className="w-full px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors"
              >
                {isAuthenticated ? 'Back to My Trips' : 'Back to home'}
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
          <ErrorBanner
            title="Trip workspace unavailable"
            message={error || 'We could not find a trip matching that join code.'}
            onRetry={() => loadBundle(false)}
            actionLabel={isAuthenticated ? 'Back to My Trips' : 'Back to home'}
            onAction={onGoHome}
          />
        </div>
      </div>
    );
  }

  const isPrivateTrip = bundle.trip.visibility === 'private';

  const tabs: Array<{
    key: TabKey;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'route', label: 'Route & Map', shortLabel: 'Route', icon: MapPin },
    { key: 'expenses', label: 'Expenses', shortLabel: 'Expenses', icon: Receipt },
    { key: 'balances', label: 'Balances & Audit', shortLabel: 'Balances', icon: Scale },
    { key: 'members', label: 'Members', shortLabel: 'Members', icon: Users },
    {
      key: 'settlement',
      label: bundle.trip.status === 'closed' ? 'Settlement' : 'Settlement Preview',
      shortLabel: 'Settle',
      icon: PieChart,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-black text-slate-900 dark:text-neutral-100 flex flex-col pb-20 md:pb-8 transition-colors duration-150">
      <TripHeader
        trip={bundle.trip}
        currentMember={currentMember}
        syncStatus={syncStatus}
        activeConnections={activeConnections}
        onGoHome={onGoHome}
        onOpenInvite={() => setInviteOpen(true)}
        onOpenAddExpense={() => {
          setEditingExpense(null);
          setExpenseModalOpen(true);
        }}
        onToggleTripStatus={handleToggleTripStatus}
        togglingStatus={togglingStatus}
      />

      {isPrivateTrip ? (
        <div className="bg-slate-100/90 dark:bg-neutral-950/70 border-b border-slate-200 dark:border-neutral-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-600 dark:text-neutral-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-neutral-200">
                <Lock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                {currentMember?.isGuest ? 'Guest session' : 'Private trip'}
              </span>
              {currentMember && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {currentMember.name}{' '}
                    <span className="text-slate-500 dark:text-neutral-500">
                      ({currentMember.role === 'admin' ? 'Trip Admin' : 'Member'})
                    </span>
                  </span>
                </>
              )}
            </div>

            {currentMember?.isGuest && (
              <button
                type="button"
                disabled={claimingGuest}
                onClick={() => {
                  if (isAuthenticated) {
                    handleClaimGuestProfile(bundle.trip.id, currentMember.id);
                  } else {
                    openAuthModal({
                      mode: 'signup',
                      message: `Save "${bundle.trip.name}" to an account so you can reopen it anytime from My Trips.`,
                      onSuccess: () => {
                        handleClaimGuestProfile(bundle.trip.id, currentMember.id);
                      },
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 bg-white dark:bg-neutral-900 border border-indigo-200 dark:border-indigo-900/70 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                {claimingGuest
                  ? 'Saving...'
                  : isAuthenticated
                    ? 'Link to my account'
                    : 'Save trip to an account'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <RoleSwitcherBar
          trip={bundle.trip}
          members={bundle.members}
          currentMemberId={currentMemberId}
          onSwitchMember={handleSelectMember}
          onResetDemo={bundle.trip.isDemo ? handleResetDemo : undefined}
          onOpenDemoGuide={bundle.trip.isDemo ? () => setDemoGuideOpen(true) : undefined}
          resettingDemo={resettingDemo}
        />
      )}

      {/* Desktop Top Tab Navigation */}
      <div className="hidden md:block bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <nav className="flex items-center gap-1" role="tablist" aria-label="Trip sections">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.key)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300'
                      : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:border-slate-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'route' && (
          <RouteTab
            bundle={bundle}
            onBundleChange={setBundle}
            onRefresh={() => loadBundle(true)}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesTab
            bundle={bundle}
            onAddExpense={() => {
              setEditingExpense(null);
              setExpenseModalOpen(true);
            }}
            onEditExpense={(exp) => {
              setEditingExpense(exp);
              setExpenseModalOpen(true);
            }}
            onDeleteExpense={async (expenseId) => {
              const updated = await deleteExpense(bundle.trip.id, expenseId);
              setBundle(updated);
              showToast('Expense deleted.', 'success');
            }}
          />
        )}

        {activeTab === 'balances' && <BalancesTab bundle={bundle} />}

        {activeTab === 'members' && (
          <MembersTab
            bundle={bundle}
            currentMember={currentMember}
            onBundleChange={setBundle}
          />
        )}

        {activeTab === 'settlement' && (
          <SettlementDashboard
            bundle={bundle}
            currentMember={currentMember}
            onCloseTrip={handleToggleTripStatus}
            closingTrip={togglingStatus}
          />
        )}
      </main>

      {/* Mobile Floating + Add Expense Action */}
      {bundle.trip.status === 'active' && (
        <button
          type="button"
          onClick={() => {
            setEditingExpense(null);
            setExpenseModalOpen(true);
          }}
          aria-label="Add expense"
          className="md:hidden fixed right-4 bottom-16 z-30 w-12 h-12 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg flex items-center justify-center transition-transform active:scale-95"
        >
          <Plus className="w-5 h-5" />
        </button>
      )}

      {/* Mobile Fixed Bottom Navigation Bar (56px height) */}
      <nav
        aria-label="Mobile trip navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white dark:bg-neutral-950 border-t border-slate-200 dark:border-neutral-800 grid grid-cols-5"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-1">{tab.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <InviteModal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        trip={bundle.trip}
        currentMember={currentMember}
        onTripUpdated={setBundle}
      />

      {!isPrivateTrip && (
        <MemberJoinGate
          open={joinGateOpen}
          trip={bundle.trip}
          members={bundle.members}
          onSelectExisting={handleSelectMember}
          onJoinNew={handleJoinAsNew}
        />
      )}

      <ExpenseModal
        open={expenseModalOpen}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
        }}
        currency={bundle.trip.baseCurrency}
        tripStartDate={bundle.trip.startDate}
        tripEndDate={bundle.trip.endDate}
        members={bundle.members}
        currentMember={currentMember}
        editingExpense={editingExpense}
        onSave={async (payload) => {
          const updated = await upsertExpenseAtomic(bundle.trip.id, payload);
          setBundle(updated);
          showToast(
            payload.expenseId ? 'Expense updated.' : 'Expense added and balances recalculated.',
            'success'
          );
        }}
      />

      {bundle.trip.isDemo && (
        <DemoKickoffModal
          open={demoGuideOpen}
          onClose={() => setDemoGuideOpen(false)}
          mode="replay"
        />
      )}
    </div>
  );
}
