import type React from 'react';
import { useRef, useState } from 'react';
import { MapPin, Receipt, Scale, Users, PieChart, Plus, Lock, UserCheck } from 'lucide-react';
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
import { InvitePreviewScreen } from './InvitePreviewScreen';
import { PrivateAccessDenied } from './PrivateAccessDenied';
import { DemoKickoffModal } from '../landing/DemoKickoffModal';
import { LoadingSkeleton, ErrorBanner } from '../ui/StateCards';
import { useToast } from '../ui/Toast';
import { useAuth } from '../../lib/auth/AuthContext';
import { useTripWorkspace, type WorkspaceTabKey } from '../../hooks/useTripWorkspace';
import { deleteExpense, upsertExpenseAtomic } from '../../lib/api/tripService';
import type { Expense } from '../../types/trip';

interface TripWorkspaceProps {
  joinCode: string;
  inviteToken?: string | null;
  onGoHome: () => void;
}

export function TripWorkspace({ joinCode, inviteToken, onGoHome }: TripWorkspaceProps) {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const {
    bundle,
    setBundle,
    invitePreview,
    accessDenied,
    loading,
    error,
    activeTab,
    setActiveTab,
    currentMemberId,
    currentMember,
    joinGateOpen,
    joiningInvite,
    joinInviteError,
    claimingGuest,
    syncStatus,
    activeConnections,
    togglingStatus,
    resettingDemo,
    loadBundle,
    handleSelectMember,
    handleJoinAsNew,
    handleCompleteInviteJoin,
    handleClaimGuestProfile,
    handleToggleTripStatus,
    handleResetDemo,
    markSkipNextAutoReload,
  } = useTripWorkspace(joinCode, inviteToken);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [demoGuideOpen, setDemoGuideOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <LoadingSkeleton rows={5} />
        </div>
      </div>
    );
  }

  if (invitePreview) {
    return (
      <InvitePreviewScreen
        preview={invitePreview}
        user={user}
        isAuthenticated={isAuthenticated}
        joining={joiningInvite}
        error={joinInviteError}
        onGoHome={onGoHome}
        onJoin={handleCompleteInviteJoin}
        onOpenAuthForInvite={(preview) =>
          openAuthModal({
            mode: 'signup',
            message: `Create an account or sign in to join "${preview.trip.name}" and keep it saved in My Trips.`,
            onSuccess: (signedInUser) => {
              markSkipNextAutoReload();
              handleCompleteInviteJoin(signedInUser.displayName, preview);
            },
          })
        }
      />
    );
  }

  if (accessDenied) {
    return (
      <PrivateAccessDenied
        code={accessDenied.code}
        message={accessDenied.message}
        user={user}
        isAuthenticated={isAuthenticated}
        onGoHome={onGoHome}
        onSignIn={() =>
          openAuthModal({
            mode: 'login',
            message: 'Sign in with an account that is already a member of this private trip.',
          })
        }
      />
    );
  }

  if (error || !bundle) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black">
        <main id="main-content" tabIndex={-1} className="max-w-2xl mx-auto px-4 sm:px-6 py-16 focus:outline-none">
          <ErrorBanner
            title="Trip workspace unavailable"
            message={error || 'We could not find a trip matching that join code.'}
            onRetry={() => loadBundle(false)}
            actionLabel={isAuthenticated ? 'Back to My Trips' : 'Back to home'}
            onAction={onGoHome}
          />
        </main>
      </div>
    );
  }

  const isPrivateTrip = bundle.trip.visibility === 'private';

  const tabs: Array<{
    key: WorkspaceTabKey;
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

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      setActiveTab(tabs[nextIdx].key);
      tabRefs.current[nextIdx]?.focus();
    }
  };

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
      <nav
        aria-label="Trip sections"
        className="hidden md:block bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex items-center gap-1" role="tablist" aria-label="Trip sections">
            {tabs.map((tab, idx) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={`workspace-tab-${tab.key}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={`workspace-panel-${tab.key}`}
                  tabIndex={active ? 0 : -1}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300'
                      : 'border-transparent text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:border-slate-300 dark:hover:border-neutral-700'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main Content Viewport */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 focus:outline-none"
      >
        <div
          id={`workspace-panel-${activeTab}`}
          role="tabpanel"
          aria-labelledby={`workspace-tab-${activeTab}`}
        >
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
        </div>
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
          <Plus className="w-5 h-5" aria-hidden="true" />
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
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveTab(tab.key)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-500 dark:text-neutral-400'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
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
