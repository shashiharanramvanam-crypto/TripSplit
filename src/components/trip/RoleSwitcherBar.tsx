import React from 'react';
import { Users, RotateCcw, Play } from 'lucide-react';
import type { Member, Trip } from '../../types/trip';

interface RoleSwitcherBarProps {
  trip: Trip;
  members: Member[];
  currentMemberId: string | null;
  onSwitchMember: (memberId: string) => void;
  onResetDemo?: () => void;
  onOpenDemoGuide?: () => void;
  resettingDemo?: boolean;
}

export function RoleSwitcherBar({
  trip,
  members,
  currentMemberId,
  onSwitchMember,
  onResetDemo,
  onOpenDemoGuide,
  resettingDemo,
}: RoleSwitcherBarProps) {
  return (
    <div className="bg-slate-100/90 dark:bg-neutral-950/70 border-b border-slate-200 dark:border-neutral-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-neutral-400 whitespace-nowrap">
            <Users className="w-3.5 h-3.5 text-slate-500 dark:text-neutral-400" aria-hidden="true" />
            Viewing as:
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Switch active member perspective">
            {members.map((m) => {
              const active = m.id === currentMemberId;
              const suffix =
                m.role === 'admin'
                  ? ' (Admin)'
                  : m.joinedAt.slice(0, 10) > trip.startDate
                    ? ' (Late joiner)'
                    : !m.isActive
                      ? ' (Left)'
                      : '';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSwitchMember(m.id)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-neutral-900 text-indigo-700 dark:text-indigo-300 shadow-xs border border-slate-200 dark:border-neutral-700'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-white/60 dark:hover:bg-neutral-900/60'
                  }`}
                >
                  {m.name}
                  <span className="text-[11px] font-normal text-slate-500 dark:text-neutral-400">{suffix}</span>
                </button>
              );
            })}
          </div>
        </div>

        {trip.isDemo && (onOpenDemoGuide || onResetDemo) && (
          <div className="flex items-center gap-1.5">
            {onOpenDemoGuide && (
              <button
                type="button"
                onClick={onOpenDemoGuide}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-white dark:hover:bg-neutral-900 rounded-md transition-colors whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                Watch guide
              </button>
            )}
            {onResetDemo && (
              <button
                type="button"
                onClick={onResetDemo}
                disabled={resettingDemo}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-neutral-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-neutral-900 rounded-md transition-colors whitespace-nowrap disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                {resettingDemo ? 'Resetting...' : 'Reset demo'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
