import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Receipt, Scale, Users, PieChart, Plus } from 'lucide-react';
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
import { LoadingSkeleton, ErrorBanner } from '../ui/StateCards';
import { useToast } from '../ui/Toast';
import {
  deleteExpense,
  getTripBundleByJoinCode,
  joinTripAsMember,
  launchOrResetDemoTrip,
  setTripStatus,
  subscribeToTripChanges,
  upsertExpenseAtomic,
  type SyncStatus,
} from '../../lib/api/tripService';
import type { Expense, TripBundle } from '../../types/trip';

type TabKey = 'route' | 'expenses' | 'balances' | 'members' | 'settlement';

interface TripWorkspaceProps {
  joinCode: string;
  onGoHome: () => void;
}

export function TripWorkspace({ joinCode, onGoHome }: TripWorkspaceProps) {
  const { showToast } = useToast();

  const [bundle, setBundle] = useState<TripBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabKey>('route');
  const [currentMemberId, setCurrentMemberId] = useState<string | null>(null);
  const [joinGateOpen, setJoinGateOpen] = useState(false);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [activeConnections, setActiveConnections] = useState(1);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);

  const loadBundle = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const fetched = await getTripBundleByJoinCode(joinCode);
        setBundle(fetched);

        // Resolve local member identity
        const key = `tripsplit_member_${fetched.trip.id}`;
        const savedId = localStorage.getItem(key);
        const validSaved = fetched.members.find((m) => m.id === savedId);
        if (validSaved) {
          setCurrentMemberId(validSaved.id);
          setJoinGateOpen(false);
        } else if (fetched.trip.isDemo && fetched.members[0]) {
          // Zero-friction demo mode defaults to Admin Aman while allowing instant Role Switcher
          const admin = fetched.members.find((m) => m.role === 'admin') ?? fetched.members[0];
          localStorage.setItem(key, admin.id);
          setCurrentMemberId(admin.id);
          setJoinGateOpen(false);
        } else {
          setCurrentMemberId(null);
          setJoinGateOpen(true);
        }
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to load trip.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [joinCode]
  );

  useEffect(() => {
    loadBundle(false);
  }, [loadBundle]);

  // Subscribe to real-time WebSocket updates for this trip room
  useEffect(() => {
    if (!joinCode) return;
    const unsubscribe = subscribeToTripChanges(
      joinCode,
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
  }, [joinCode, loadBundle]);

  const currentMember = bundle?.members.find((m) => m.id === currentMemberId) ?? null;

  const handleSelectMember = (memberId: string) => {
    if (!bundle) return;
    localStorage.setItem(`tripsplit_member_${bundle.trip.id}`, memberId);
    setCurrentMemberId(memberId);
    setJoinGateOpen(false);
  };

  const handleJoinAsNew = async (name: string) => {
    if (!bundle) return;
    const { bundle: updated, member } = await joinTripAsMember(bundle.trip.id, name);
    localStorage.setItem(`tripsplit_member_${updated.trip.id}`, member.id);
    setBundle(updated);
    setCurrentMemberId(member.id);
    setJoinGateOpen(false);
    showToast(`Welcome, ${member.name}! Your join timestamp has been recorded.`, 'success');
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

  if (error || !bundle) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] dark:bg-black">
        <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
          <ErrorBanner
            title="Trip workspace unavailable"
            message={error || 'We could not find a trip matching that join code.'}
            onRetry={() => loadBundle(false)}
            actionLabel="Back to home"
            onAction={onGoHome}
          />
        </div>
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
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

      <RoleSwitcherBar
        trip={bundle.trip}
        members={bundle.members}
        currentMemberId={currentMemberId}
        onSwitchMember={handleSelectMember}
        onResetDemo={bundle.trip.isDemo ? handleResetDemo : undefined}
        resettingDemo={resettingDemo}
      />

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
      <InviteModal open={inviteOpen} onClose={() => setInviteOpen(false)} trip={bundle.trip} />

      <MemberJoinGate
        open={joinGateOpen}
        trip={bundle.trip}
        members={bundle.members}
        onSelectExisting={handleSelectMember}
        onJoinNew={handleJoinAsNew}
      />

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
    </div>
  );
}
