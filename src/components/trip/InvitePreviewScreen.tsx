import { useState } from 'react';
import { ArrowRight, ChevronLeft, Lock, UserCheck, UserPlus } from 'lucide-react';
import { ThemeToggle } from '../ui/ThemeToggle';
import { INPUT_CLASS } from '../ui/FormField';
import type { AuthUser, TripInvitePreview } from '../../types/trip';

interface InvitePreviewScreenProps {
  preview: TripInvitePreview;
  user: AuthUser | null;
  isAuthenticated: boolean;
  joining: boolean;
  error: string | null;
  onGoHome: () => void;
  onJoin: (displayName: string, preview: TripInvitePreview) => void;
  onOpenAuthForInvite: (preview: TripInvitePreview) => void;
}

export function InvitePreviewScreen({
  preview,
  user,
  isAuthenticated,
  joining,
  error,
  onGoHome,
  onJoin,
  onOpenAuthForInvite,
}: InvitePreviewScreenProps) {
  const [guestJoinName, setGuestJoinName] = useState('');

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-black text-slate-900 dark:text-neutral-100 flex flex-col">
      <header className="bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            {isAuthenticated ? 'My Trips' : 'TripSplit'}
          </button>
          <ThemeToggle />
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex items-center justify-center px-4 py-12 focus:outline-none"
      >
        <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              Private trip invitation
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-neutral-50">
              {preview.trip.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 dark:text-neutral-400">
              <span>
                {preview.trip.origin} → {preview.trip.destination}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {preview.trip.startDate} to {preview.trip.endDate}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {preview.trip.memberCount}{' '}
                {preview.trip.memberCount === 1 ? 'traveler' : 'travelers'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-neutral-400 pt-1">
              Route details and group expenses stay private until you join. Your join timestamp is
              recorded automatically so earlier expenses are excluded.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          {isAuthenticated && user ? (
            <div className="space-y-3">
              <button
                type="button"
                disabled={joining}
                onClick={() => onJoin(user.displayName, preview)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                <UserCheck className="w-4 h-4" aria-hidden="true" />
                {joining ? 'Joining trip...' : `Join trip as ${user.displayName}`}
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
                  onClick={() => onOpenAuthForInvite(preview)}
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
                  onJoin(guestJoinName, preview);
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
                    className={INPUT_CLASS}
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-neutral-100 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-60 rounded-lg transition-colors"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  {joining ? 'Joining as guest...' : 'Join trip as guest'}
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
