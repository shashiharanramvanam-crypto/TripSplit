import React, { useMemo, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { Modal } from '../ui/Modal';
import {
  computeMemberAudit,
  computeMemberBalances,
  extractDateKey,
} from '../../lib/finance/calculator';
import { formatMoney, formatSignedMoney } from '../../lib/finance/currency';
import type { AuditStatus, Member, TripBundle } from '../../types/trip';

interface BalancesTabProps {
  bundle: TripBundle;
}

function auditStatusMeta(status: AuditStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'INCLUDED':
      return { label: 'Included', colorClass: 'text-emerald-700 dark:text-emerald-400' };
    case 'ADMIN_OVERRIDE':
      return { label: 'Admin override', colorClass: 'text-amber-700 dark:text-amber-400' };
    case 'EXCLUDED_LATE_JOINER':
      return { label: 'Excluded · Joined later', colorClass: 'text-slate-500 dark:text-neutral-400' };
    case 'EXCLUDED_EARLY_EXIT':
      return { label: 'Excluded · Left earlier', colorClass: 'text-slate-500 dark:text-neutral-400' };
    case 'EXCLUDED_PARTIAL_SPLIT':
      return { label: 'Excluded · Partial group', colorClass: 'text-slate-500 dark:text-neutral-400' };
  }
}

export function BalancesTab({ bundle }: BalancesTabProps) {
  const [auditMember, setAuditMember] = useState<Member | null>(null);
  const currency = bundle.trip.baseCurrency;

  const balances = useMemo(
    () => computeMemberBalances(bundle.members, bundle.expenses),
    [bundle.members, bundle.expenses]
  );

  const totalSpendMinor = useMemo(
    () => bundle.expenses.reduce((sum, e) => sum + e.amountMinor, 0),
    [bundle.expenses]
  );

  const maxBarValue = useMemo(() => {
    const maxVal = balances.reduce(
      (max, b) => Math.max(max, b.paidMinor, b.consumedMinor),
      0
    );
    return maxVal > 0 ? maxVal : 1;
  }, [balances]);

  const memberById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m])),
    [bundle.members]
  );

  const auditItems = useMemo(() => {
    if (!auditMember) return [];
    return computeMemberAudit(auditMember, bundle.expenses);
  }, [auditMember, bundle.expenses]);

  const auditMemberBalance = useMemo(() => {
    if (!auditMember) return null;
    return balances.find((b) => b.memberId === auditMember.id) ?? null;
  }, [auditMember, balances]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
            Live running balances
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Total spend{' '}
            <span className="font-mono-num font-semibold text-slate-800 dark:text-neutral-200">
              {formatMoney(totalSpendMinor, currency)}
            </span>{' '}
            · Click any traveler to inspect their line-by-line expense audit.
          </p>
        </div>
      </div>

      {/* Member Balance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {balances.map((b) => {
          const member = memberById.get(b.memberId);
          const isOwed = b.netBalanceMinor > 0;
          const owes = b.netBalanceMinor < 0;
          const paidWidth = Math.round((b.paidMinor / maxBarValue) * 100);
          const consumedWidth = Math.round((b.consumedMinor / maxBarValue) * 100);

          return (
            <button
              key={b.memberId}
              type="button"
              onClick={() => member && setAuditMember(member)}
              className="text-left bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 hover:border-indigo-300 dark:hover:border-indigo-700 rounded-xl p-5 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-neutral-100">{b.name}</h3>
                    <span className="text-xs text-slate-500 dark:text-neutral-400">
                      · {b.role === 'admin' ? 'Admin' : 'Member'}
                      {!b.isActive ? ' · Left' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                    Joined <span className="font-mono-num">{member?.joinedAt.slice(0, 10)}</span>
                    {member?.leftAt ? ` · Left ${member.leftAt.slice(0, 10)}` : ''}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p
                    className={`text-lg font-bold font-mono-num ${
                      isOwed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : owes
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-600 dark:text-neutral-400'
                    }`}
                  >
                    {formatSignedMoney(b.netBalanceMinor, currency)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-neutral-400">
                    {isOwed ? 'is owed' : owes ? 'owes' : 'settled'}
                  </p>
                </div>
              </div>

              {/* Paid vs Consumed comparison bars */}
              <div className="mt-4 space-y-2 text-xs">
                <div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-neutral-400 mb-1">
                    <span>Paid upfront</span>
                    <span className="font-mono-num font-medium text-slate-900 dark:text-neutral-100">
                      {formatMoney(b.paidMinor, currency)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-neutral-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-500 rounded-full"
                      style={{ width: `${paidWidth}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-neutral-400 mb-1">
                    <span>Actual consumed share</span>
                    <span className="font-mono-num font-medium text-slate-900 dark:text-neutral-100">
                      {formatMoney(b.consumedMinor, currency)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 dark:bg-neutral-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-400 dark:bg-neutral-500 rounded-full"
                      style={{ width: `${consumedWidth}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-neutral-800 flex items-center justify-between text-xs font-medium text-indigo-700 dark:text-indigo-400">
                <span>View expense audit trail</span>
                <ChevronRight className="w-4 h-4" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Audit Drawer Modal */}
      <Modal
        open={Boolean(auditMember)}
        onClose={() => setAuditMember(null)}
        title={auditMember ? `${auditMember.name} — Expense Audit` : 'Expense Audit'}
        subtitle={
          auditMember
            ? `Joined ${auditMember.joinedAt.slice(0, 10)}${auditMember.leftAt ? ` · Left ${auditMember.leftAt.slice(0, 10)}` : ' · Active'}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {auditMemberBalance && (
          <div className="grid grid-cols-3 gap-3 pb-4 mb-4 border-b border-slate-200 dark:border-neutral-800 text-center">
            <div>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Paid</p>
              <p className="text-sm font-semibold font-mono-num text-slate-900 dark:text-neutral-100 mt-0.5">
                {formatMoney(auditMemberBalance.paidMinor, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Consumed</p>
              <p className="text-sm font-semibold font-mono-num text-slate-900 dark:text-neutral-100 mt-0.5">
                {formatMoney(auditMemberBalance.consumedMinor, currency)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Net balance</p>
              <p
                className={`text-sm font-bold font-mono-num mt-0.5 ${
                  auditMemberBalance.netBalanceMinor > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : auditMemberBalance.netBalanceMinor < 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-700 dark:text-neutral-300'
                }`}
              >
                {formatSignedMoney(auditMemberBalance.netBalanceMinor, currency)}
              </p>
            </div>
          </div>
        )}

        {auditItems.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-neutral-400 py-6 text-center">No expenses recorded on this trip yet.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-neutral-800">
            {auditItems.map((item) => {
              const meta = auditStatusMeta(item.status);
              return (
                <div key={item.expenseId} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-neutral-100 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                      <span className="font-mono-num">{extractDateKey(item.expenseDate)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className={`font-medium ${meta.colorClass}`}>{meta.label}</span>
                    </p>
                  </div>
                  <div className="text-right shrink-0 text-xs font-mono-num">
                    <p className="font-semibold text-slate-900 dark:text-neutral-100">
                      Share: {formatMoney(item.shareMinor, currency)}
                    </p>
                    {item.paidMinor > 0 && (
                      <p className="text-emerald-700 dark:text-emerald-400">
                        Paid: {formatMoney(item.paidMinor, currency)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Modal>
    </div>
  );
}
