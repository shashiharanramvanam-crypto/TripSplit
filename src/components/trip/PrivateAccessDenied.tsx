
import { ChevronLeft, Lock } from 'lucide-react';
import { ThemeToggle } from '../ui/ThemeToggle';
import type { AuthUser } from '../../types/trip';

interface PrivateAccessDeniedProps {
  code: string;
  message: string;
  user: AuthUser | null;
  isAuthenticated: boolean;
  onGoHome: () => void;
  onSignIn: () => void;
}

export function PrivateAccessDenied({
  code,
  message,
  user,
  isAuthenticated,
  onGoHome,
  onSignIn,
}: PrivateAccessDeniedProps) {
  const isRevoked = code === 'INVITE_REVOKED';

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
              {message}
            </p>
          </div>

          <div className="space-y-2.5 pt-1">
            {!isAuthenticated ? (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                Sign in with invited account
              </button>
            ) : (
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Signed in as{' '}
                <span className="font-medium text-slate-700 dark:text-neutral-300">
                  {user?.email}
                </span>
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
