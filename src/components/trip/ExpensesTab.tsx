import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2 } from 'lucide-react';
import { EmptyState } from '../ui/StateCards';
import { extractDateKey } from '../../lib/finance/calculator';
import { formatMoney } from '../../lib/finance/currency';
import {
  EXPENSE_CATEGORIES,
  type Expense,
  type ExpenseCategory,
  type TripBundle,
} from '../../types/trip';

interface ExpensesTabProps {
  bundle: TripBundle;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => Promise<void>;
}

export function ExpensesTab({
  bundle,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
}: ExpensesTabProps) {
  const isClosed = bundle.trip.status === 'closed';
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const memberNameById = useMemo(
    () => new Map(bundle.members.map((m) => [m.id, m.name])),
    [bundle.members]
  );

  const categoryLabelByVal = useMemo(
    () => new Map(EXPENSE_CATEGORIES.map((c) => [c.value, c.label])),
    []
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bundle.expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (
        memberFilter !== 'all' &&
        e.paidByMemberId !== memberFilter &&
        !e.splits.some((s) => s.memberId === memberFilter)
      ) {
        return false;
      }
      if (q && !e.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [bundle.expenses, categoryFilter, memberFilter, search]);

  const totalFilteredMinor = useMemo(
    () => filteredExpenses.reduce((sum, e) => sum + e.amountMinor, 0),
    [filteredExpenses]
  );

  const handleDelete = async (expense: Expense) => {
    setDeletingId(expense.id);
    try {
      await onDeleteExpense(expense.id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-neutral-100">
            Shared expenses ({filteredExpenses.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
            Showing total{' '}
            <span className="font-mono-num font-semibold text-slate-800 dark:text-neutral-200">
              {formatMoney(totalFilteredMinor, bundle.trip.baseCurrency)}
            </span>
            {bundle.expenses.length !== filteredExpenses.length
              ? ` of ${bundle.expenses.length} total entries`
              : ''}
          </p>
        </div>

        {!isClosed && (
          <button
            type="button"
            onClick={onAddExpense}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add expense
          </button>
        )}
      </div>

      {/* Filters Row */}
      <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expenses by title..."
              aria-label="Search expenses"
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-slate-50 dark:bg-black text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500 border border-slate-200 dark:border-neutral-700 rounded-lg focus:bg-white dark:focus:bg-black focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-600 dark:focus:border-indigo-400"
            />
          </div>

          <div className="sm:w-48 shrink-0">
            <label htmlFor="expense-member-filter" className="sr-only">
              Filter by member
            </label>
            <select
              id="expense-member-filter"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-black text-slate-900 dark:text-neutral-100 border border-slate-200 dark:border-neutral-700 rounded-lg"
            >
              <option value="all">All members</option>
              {bundle.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1 overflow-x-auto pb-0.5" role="group" aria-label="Filter by category">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              categoryFilter === 'all'
                ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-900 hover:text-slate-900 dark:hover:text-neutral-100'
            }`}
          >
            All categories
          </button>
          {EXPENSE_CATEGORIES.map((cat) => (
            <button
              key={cat.value}
              type="button"
              onClick={() => setCategoryFilter(cat.value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === cat.value
                  ? 'bg-slate-900 dark:bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-neutral-400 hover:bg-slate-100 dark:hover:bg-neutral-900 hover:text-slate-900 dark:hover:text-neutral-100'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Expense List */}
      {bundle.expenses.length === 0 ? (
        <EmptyState
          title="No expenses logged yet"
          description="Add fixed upfront costs like hotel bookings or track daily meals, cabs, and activities as you travel."
          actionLabel={isClosed ? undefined : 'Log first expense'}
          onAction={isClosed ? undefined : onAddExpense}
        />
      ) : filteredExpenses.length === 0 ? (
        <EmptyState
          title="No matching expenses"
          description="Try clearing your search query or switching category and member filters."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setCategoryFilter('all');
            setMemberFilter('all');
          }}
        />
      ) : (
        <div className="bg-white dark:bg-neutral-950 border border-slate-200 dark:border-neutral-800 rounded-xl divide-y divide-slate-200 dark:divide-neutral-800 overflow-hidden">
          {filteredExpenses.map((expense) => {
            const payerName = memberNameById.get(expense.paidByMemberId) ?? 'Unknown';
            const hasOverride = expense.splits.some((s) => s.isAdminOverride);
            const splitNames = expense.splits
              .map((s) => memberNameById.get(s.memberId) ?? 'Member')
              .join(', ');

            return (
              <div
                key={expense.id}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 dark:hover:bg-neutral-900/40 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">{expense.title}</h3>
                    <span className="text-xs text-slate-500 dark:text-neutral-400">
                      · {categoryLabelByVal.get(expense.category) ?? expense.category}
                    </span>
                    <span className="text-xs font-mono-num text-slate-500 dark:text-neutral-400">
                      · {extractDateKey(expense.expenseDate)}
                    </span>
                    {expense.isFixedUpfront && (
                      <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">· Fixed upfront</span>
                    )}
                    {hasOverride && (
                      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">· Admin override</span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-neutral-400 mt-1">
                    Paid by <span className="font-medium text-slate-900 dark:text-neutral-100">{payerName}</span> ·{' '}
                    {expense.splitType === 'equal' ? 'Equal split' : 'Exact split'} among{' '}
                    <span className="text-slate-800 dark:text-neutral-200">{splitNames}</span>
                  </p>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-num text-slate-500 dark:text-neutral-400">
                    {expense.splits.map((s) => (
                      <span key={s.id}>
                        {memberNameById.get(s.memberId) ?? 'Member'}:{' '}
                        {formatMoney(s.shareMinor, bundle.trip.baseCurrency)}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span className="text-base font-semibold font-mono-num text-slate-900 dark:text-neutral-100">
                    {formatMoney(expense.amountMinor, bundle.trip.baseCurrency)}
                  </span>

                  {!isClosed && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditExpense(expense)}
                        aria-label={`Edit ${expense.title}`}
                        className="p-2 text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100 hover:bg-slate-100 dark:hover:bg-neutral-900 rounded-lg transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(expense)}
                        disabled={deletingId === expense.id}
                        aria-label={`Delete ${expense.title}`}
                        className="p-2 text-slate-500 dark:text-neutral-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 disabled:opacity-40 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
