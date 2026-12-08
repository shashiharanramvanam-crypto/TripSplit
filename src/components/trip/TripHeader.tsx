import React from 'react';
import { ChevronLeft, Share2, Lock, Unlock, Plus, Wifi, WifiOff } from 'lucide-react';
import { ThemeToggle } from '../ui/ThemeToggle';
import type { Member, Trip } from '../../types/trip';
import type { SyncStatus } from '../../lib/api/tripService';

interface TripHeaderProps {
  trip: Trip;
  currentMember: Member | null;
  syncStatus: SyncStatus;
  activeConnections: number;
  onGoHome: () => void;
  onOpenInvite: () => void;
  onOpenAddExpense: () => void;
  onToggleTripStatus: () => void;
  togglingStatus: boolean;
}

export function TripHeader({
  trip,
  currentMember,
  syncStatus,
  activeConnections,
  onGoHome,
  onOpenInvite,
  onOpenAddExpense,
  onToggleTripStatus,
  togglingStatus,
}: TripHeaderProps) {
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = trip.status === 'closed';

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-neutral-950 border-b border-slate-200 dark:border-neutral-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Breadcrumb + Unboxed Trip Metadata */}
        <div className="min-w-0 flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Back to TripSplit home"
            className="p-2 -ml-2 rounded-lg text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 transition-colors shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-neutral-100 truncate">
                {trip.name}
              </h1>
              <span
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  isClosed ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                · {isClosed ? 'Closed' : 'Active'}
              </span>
              {trip.visibility === 'private' && (
                <span
                  className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-neutral-400 whitespace-nowrap shrink-0"
                  title="Private to invited trip members"
                >
                  <Lock className="w-3 h-3" aria-hidden="true" />
                  Private
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
              <span className="truncate max-w-[140px] sm:max-w-none">
                {trip.origin} → {trip.destination}
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="font-mono-num whitespace-nowrap hidden sm:inline">
                {trip.startDate} to {trip.endDate}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{trip.baseCurrency}</span>
              <span aria-hidden="true" className="hidden md:inline">·</span>
              <span
                className="hidden md:inline-flex items-center gap-1 whitespace-nowrap"
                title="Real-time WebSocket connection status"
              >
                {syncStatus === 'live' ? (
                  <>
                    <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <span className="text-slate-600 dark:text-neutral-300">
                      Live sync{activeConnections > 1 ? ` (${activeConnections} tabs)` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <span className="text-amber-700 dark:text-amber-400">
                      {syncStatus === 'connecting' ? 'Connecting...' : 'Reconnecting...'}
                    </span>
                  </>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Single-line workspace actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggle className="w-8 h-8 sm:w-9 sm:h-9" />

          <button
            type="button"
            onClick={onOpenInvite}
            aria-label="Invite friends"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Invite</span>
          </button>

          {!isClosed && (
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add expense
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onToggleTripStatus}
              disabled={togglingStatus}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
                isClosed
                  ? 'text-slate-800 dark:text-neutral-100 bg-slate-100 dark:bg-neutral-900 hover:bg-slate-200 dark:hover:bg-neutral-800 border border-slate-300 dark:border-neutral-700'
                  : 'text-slate-800 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800'
              }`}
            >
              {isClosed ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span className="sm:hidden">{togglingStatus ? '...' : 'Reopen'}</span>
                  <span className="hidden sm:inline">{togglingStatus ? 'Reopening...' : 'Reopen trip'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span className="sm:hidden">{togglingStatus ? '...' : 'Settle'}</span>
                  <span className="hidden sm:inline">{togglingStatus ? 'Closing...' : 'Close & settle'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
