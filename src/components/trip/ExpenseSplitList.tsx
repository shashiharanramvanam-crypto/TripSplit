
import { Check, ShieldAlert } from 'lucide-react';
import { formatMoney } from '../../lib/finance/currency';
import type { CurrencyCode, Member, SplitType } from '../../types/trip';

interface MemberEligibility {
  eligible: boolean;
  reason: 'active' | 'late_joiner' | 'early_exit';
}

interface ExpenseSplitListProps {
  members: Member[];
  currency: CurrencyCode;
  isAdmin: boolean;
  splitType: SplitType;
  selectedIds: string[];
  parsedAmountMinor: number;
  eligibilityByMember: Map<string, MemberEligibility>;
  equalPreviewMap: Map<string, number>;
  exactInputs: Record<string, string>;
  exactValidation: { valid: boolean; differenceMinor: number };
  onToggleMember: (member: Member) => void;
  onExactInputChange: (memberId: string, value: string) => void;
}

export function ExpenseSplitList({
  members,
  currency,
  isAdmin,
  splitType,
  selectedIds,
  parsedAmountMinor,
  eligibilityByMember,
  equalPreviewMap,
  exactInputs,
  exactValidation,
  onToggleMember,
  onExactInputChange,
}: ExpenseSplitListProps) {
  return (
    <div className="border border-slate-200 dark:border-neutral-800 rounded-xl overflow-hidden">
      <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-neutral-900/70 border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700 dark:text-neutral-300">
          Split among ({selectedIds.length} selected)
        </span>
        {splitType === 'exact' && (
          <span
            aria-live="polite"
            className={`font-mono-num font-semibold ${
              exactValidation.valid
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {exactValidation.valid
              ? 'Remaining: 0'
              : `Remaining: ${formatMoney(exactValidation.differenceMinor, currency)}`}
          </span>
        )}
      </div>

      <div className="divide-y divide-slate-200 dark:divide-neutral-800">
        {members.map((m) => {
          const elig = eligibilityByMember.get(m.id) ?? { eligible: true, reason: 'active' };
          const checked = selectedIds.includes(m.id);
          const isOverridden = checked && !elig.eligible;
          const lockedOut = !elig.eligible && !isAdmin;
          const equalShare = equalPreviewMap.get(m.id) ?? 0;

          return (
            <div
              key={m.id}
              className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                lockedOut
                  ? 'bg-slate-50/70 dark:bg-neutral-950/40 opacity-70'
                  : 'bg-white dark:bg-neutral-950'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={
                    elig.eligible
                      ? `Include ${m.name} in split`
                      : isAdmin
                        ? `Admin override: include ${m.name}`
                        : `${m.name} excluded (${elig.reason === 'late_joiner' ? 'joined later' : 'left earlier'})`
                  }
                  disabled={lockedOut}
                  onClick={() => onToggleMember(m)}
                  className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    checked
                      ? isOverridden
                        ? 'bg-amber-600 border-amber-600 text-white'
                        : 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white dark:bg-black border-slate-300 dark:border-neutral-600 text-transparent'
                  } disabled:cursor-not-allowed`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 dark:text-neutral-100 truncate">
                    {m.name}
                  </p>
                  {!elig.eligible && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                      <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {elig.reason === 'late_joiner'
                        ? `Joined later (${m.joinedAt.slice(0, 10)})`
                        : `Left earlier (${m.leftAt?.slice(0, 10)})`}
                      {isAdmin
                        ? isOverridden
                          ? ' · Admin override active'
                          : ' · Click box to override'
                        : ' · Excluded'}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0">
                {splitType === 'equal' ? (
                  <span
                    className={`text-xs font-mono-num font-medium ${
                      checked
                        ? 'text-slate-900 dark:text-neutral-100'
                        : 'text-slate-400 dark:text-neutral-600'
                    }`}
                  >
                    {checked && parsedAmountMinor > 0
                      ? formatMoney(equalShare, currency)
                      : formatMoney(0, currency)}
                  </span>
                ) : (
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    disabled={!checked}
                    aria-label={`Exact share for ${m.name}`}
                    value={checked ? exactInputs[m.id] ?? '' : ''}
                    onChange={(e) => onExactInputChange(m.id, e.target.value)}
                    placeholder="0.00"
                    className="w-24 px-2.5 py-1.5 text-right text-xs font-mono-num bg-white dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-300 dark:border-neutral-700 rounded-md disabled:bg-slate-100 dark:disabled:bg-neutral-900/50 disabled:text-slate-400 dark:disabled:text-neutral-600"
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
