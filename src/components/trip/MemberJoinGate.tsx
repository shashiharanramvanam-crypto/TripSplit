import type React from 'react';
import { useState } from 'react';
import { UserPlus, ArrowRight } from 'lucide-react';
import { Modal } from '../ui/Modal';
import type { Member, Trip } from '../../types/trip';

interface MemberJoinGateProps {
  open: boolean;
  trip: Trip;
  members: Member[];
  onSelectExisting: (memberId: string) => void;
  onJoinNew: (name: string) => Promise<void>;
}

export function MemberJoinGate({
  open,
  trip,
  members,
  onSelectExisting,
  onJoinNew,
}: MemberJoinGateProps) {
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) {
      setError('Please enter your display name to join this trip.');
      return;
    }
    setJoining(true);
    try {
      await onJoinNew(newName.trim());
      setNewName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join trip.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        // Fallback to first member if user dismisses without picking
        if (members[0]) onSelectExisting(members[0].id);
      }}
      title={`Welcome to ${trip.name}`}
      subtitle="Select your existing traveler profile or join as a new member."
    >
      <div className="space-y-6">
        {members.length > 0 && (
          <div>
            <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-2.5">Continue as an existing member</p>
            <div className="divide-y divide-slate-200 dark:divide-neutral-800 border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectExisting(m.id)}
                  className="w-full px-4 py-3 bg-white dark:bg-neutral-950 hover:bg-slate-50 dark:hover:bg-neutral-900/80 flex items-center justify-between text-left transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">{m.name}</p>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      {m.role === 'admin' ? 'Trip Admin' : 'Member'} · Joined{' '}
                      <span className="font-mono-num">{m.joinedAt.slice(0, 10)}</span>
                      {!m.isActive && m.leftAt ? ` · Left ${m.leftAt.slice(0, 10)}` : ''}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 dark:text-neutral-500 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-neutral-800">
          <p className="text-xs font-medium text-slate-600 dark:text-neutral-400 mb-2.5 flex items-center gap-1.5">
            <UserPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Or join as a new mid-trip member
          </p>
          <form onSubmit={handleJoin} className="space-y-3" noValidate>
            <div>
              <label htmlFor="join-member-name" className="sr-only">
                Your display name
              </label>
              <input
                id="join-member-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter your name (e.g., Kabir)"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-300 dark:border-neutral-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400"
              />
            </div>
            {error && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={joining}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {joining ? 'Joining trip...' : 'Join trip now'}
            </button>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              Your join timestamp is saved automatically so you are excluded from earlier expenses by default.
            </p>
          </form>
        </div>
      </div>
    </Modal>
  );
}
