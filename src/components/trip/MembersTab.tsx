import type React from 'react';
import { useState } from 'react';
import { UserPlus, Shield, UserMinus, UserCheck } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { joinTripAsMember, updateMemberStatus } from '../../lib/api/tripService';
import { useToast } from '../ui/Toast';
import type { Member, TripBundle } from '../../types/trip';

interface MembersTabProps {
  bundle: TripBundle;
  currentMember: Member | null;
  onBundleChange: (next: TripBundle) => void;
}

export function MembersTab({ bundle, currentMember, onBundleChange }: MembersTabProps) {
  const { showToast } = useToast();
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = bundle.trip.status === 'closed';

  const [addingName, setAddingName] = useState('');
  const [addingDate, setAddingDate] = useState(new Date().toISOString().slice(0, 10));
  const [adding, setAdding] = useState(false);

  const [leavingMember, setLeavingMember] = useState<Member | null>(null);
  const [leaveDate, setLeaveDate] = useState(new Date().toISOString().slice(0, 10));
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

  const adminCount = bundle.members.filter((m) => m.role === 'admin').length;

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingName.trim()) {
      showToast('Enter a display name for the new traveler.', 'error');
      return;
    }
    setAdding(true);
    try {
      const joinedIso = `${addingDate}T09:00:00.000Z`;
      const { bundle: updated } = await joinTripAsMember(
        bundle.trip.id,
        addingName.trim(),
        joinedIso
      );
      onBundleChange(updated);
      showToast(`${addingName.trim()} joined the trip (recorded ${addingDate}).`, 'success');
      setAddingName('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add member.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leavingMember) return;
    setBusyMemberId(leavingMember.id);
    try {
      const leftAtIso = `${leaveDate}T23:59:59.999Z`;
      const updated = await updateMemberStatus(bundle.trip.id, leavingMember.id, {
        leftAt: leftAtIso,
      });
      onBundleChange(updated);
      showToast(
        `${leavingMember.name} marked as left after ${leaveDate}. Future expenses will exclude them.`,
        'success'
      );
      setLeavingMember(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update member.', 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleReactivate = async (member: Member) => {
    setBusyMemberId(member.id);
    try {
      const updated = await updateMemberStatus(bundle.trip.id, member.id, { leftAt: null });
      onBundleChange(updated);
      showToast(`${member.name} is active again.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reactivate member.', 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleToggleRole = async (member: Member) => {
    const nextRole = member.role === 'admin' ? 'member' : 'admin';
    if (member.role === 'admin' && adminCount <= 1) {
      showToast('At least one Trip Admin is required.', 'info');
      return;
    }
    setBusyMemberId(member.id);
    try {
      const updated = await updateMemberStatus(bundle.trip.id, member.id, { role: nextRole });
      onBundleChange(updated);
      showToast(`${member.name} is now ${nextRole === 'admin' ? 'a Trip Admin' : 'a Member'}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to change role.', 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
          Trip members ({bundle.members.length})
        </h2>
        <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
          Join and exit dates govern automatic expense eligibility. Trip Admins can mark early exits or manage roles.
        </p>
      </div>

      {/* Member Roster Table/List */}
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl divide-y divide-slate-200 dark:divide-neutral-800 overflow-hidden">
        {bundle.members.map((m) => {
          const isYou = m.id === currentMember?.id;
          const isLateJoiner = m.joinedAt.slice(0, 10) > bundle.trip.startDate;
          const isBusy = busyMemberId === m.id;

          return (
            <div
              key={m.id}
              className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                    {m.name} {isYou ? '(You)' : ''}
                  </span>
                  <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                    · {m.role === 'admin' ? 'Trip Admin' : 'Member'}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      m.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    · {m.isActive ? 'Active' : `Left after ${m.leftAt?.slice(0, 10)}`}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
                  Joined <span className="font-mono-num">{m.joinedAt.slice(0, 10)}</span>
                  {isLateJoiner ? ' · Mid-trip joiner (excluded from earlier expenses)' : ''}
                </p>
              </div>

              {isAdmin && !isClosed && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleRole(m)}
                    disabled={isBusy || (m.role === 'admin' && adminCount <= 1)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    {m.role === 'admin' ? 'Make member' : 'Make admin'}
                  </button>

                  {m.isActive ? (
                    <button
                      type="button"
                      onClick={() => {
                        setLeavingMember(m);
                        setLeaveDate(bundle.trip.endDate);
                      }}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      Mark as left
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleReactivate(m)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Reactivate
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Mid-Trip Member Card */}
      {!isClosed && (
        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Add a traveler (supports mid-trip join date)
          </h3>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1">
            Friends can join via the invite link, or you can add someone right here with their exact join date.
          </p>

          <form onSubmit={handleAddMember} className="mt-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-5">
              <label htmlFor="add-member-name" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1">
                Traveler name
              </label>
              <input
                id="add-member-name"
                type="text"
                value={addingName}
                onChange={(e) => setAddingName(e.target.value)}
                placeholder="e.g., Meera"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg"
              />
            </div>
            <div className="sm:col-span-4">
              <label htmlFor="add-member-date" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1">
                Join date
              </label>
              <input
                id="add-member-date"
                type="date"
                value={addingDate}
                onChange={(e) => setAddingDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm font-mono-num bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={adding}
                className="w-full px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {adding ? 'Adding...' : 'Add member'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Early Exit Modal */}
      <Modal
        open={Boolean(leavingMember)}
        onClose={() => setLeavingMember(null)}
        title={leavingMember ? `Mark ${leavingMember.name} as left` : 'Mark member as left'}
        subtitle="Expenses dated after this exit date will automatically exclude them."
      >
        <form onSubmit={handleConfirmLeave} className="space-y-4">
          <div>
            <label htmlFor="member-leave-date" className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
              Last day on trip
            </label>
            <input
              id="member-leave-date"
              type="date"
              value={leaveDate}
              onChange={(e) => setLeaveDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-lg"
            />
            <p className="text-xs text-slate-500 dark:text-neutral-400 mt-1.5">
              {leavingMember?.name} remains eligible for expenses on or before {leaveDate}, and is excluded from all later expenses.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setLeavingMember(null)}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyMemberId === leavingMember?.id}
              className="px-4 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-lg whitespace-nowrap"
            >
              Confirm early exit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
