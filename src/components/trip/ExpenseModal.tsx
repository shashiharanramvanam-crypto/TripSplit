import type React from 'react';
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '../ui/Modal';
import { FormField, INPUT_CLASS } from '../ui/FormField';
import { ExpenseSplitList } from './ExpenseSplitList';
import {
  allocateEqualSplit,
  extractDateKey,
  isMemberEligibleForExpense,
  normalizeExpenseDateIso,
  validateExactSplit,
} from '../../lib/finance/calculator';
import { CURRENCY_CONFIG, formatMoney, fromMinor, toMinor } from '../../lib/finance/currency';
import {
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type Expense,
  type ExpenseCategory,
  type Member,
  type SplitType,
} from '../../types/trip';

interface ExpenseModalProps {
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  tripStartDate: string;
  tripEndDate: string;
  members: Member[];
  currentMember: Member | null;
  editingExpense?: Expense | null;
  onSave: (payload: {
    expenseId?: string | null;
    title: string;
    amountMinor: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidByMemberId: string;
    splitType: SplitType;
    isFixedUpfront: boolean;
    createdByMemberId: string | null;
    splits: Array<{ memberId: string; shareMinor: number; isAdminOverride: boolean }>;
  }) => Promise<void>;
}

export function ExpenseModal({
  open,
  onClose,
  currency,
  tripStartDate,
  tripEndDate,
  members,
  currentMember,
  editingExpense,
  onSave,
}: ExpenseModalProps) {
  const isAdmin = currentMember?.role === 'admin';
  const currencySymbol = CURRENCY_CONFIG[currency]?.symbol ?? '₹';

  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [expenseDate, setExpenseDate] = useState(tripStartDate);
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [isFixedUpfront, setIsFixedUpfront] = useState(false);
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overrideIds, setOverrideIds] = useState<string[]>([]);
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmountInput(String(fromMinor(editingExpense.amountMinor)));
      setCategory(editingExpense.category);
      setExpenseDate(extractDateKey(editingExpense.expenseDate));
      setPaidByMemberId(editingExpense.paidByMemberId);
      setIsFixedUpfront(editingExpense.isFixedUpfront);
      setSplitType(editingExpense.splitType);
      setSelectedIds(editingExpense.splits.map((s) => s.memberId));
      setOverrideIds(
        editingExpense.splits.filter((s) => s.isAdminOverride).map((s) => s.memberId)
      );
      const map: Record<string, string> = {};
      for (const s of editingExpense.splits) {
        map[s.memberId] = String(fromMinor(s.shareMinor));
      }
      setExactInputs(map);
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const defaultDate =
        today >= tripStartDate && today <= tripEndDate ? today : tripEndDate || tripStartDate;
      setTitle('');
      setAmountInput('');
      setCategory('food');
      setExpenseDate(defaultDate);
      setPaidByMemberId(currentMember?.id || members[0]?.id || '');
      setIsFixedUpfront(false);
      setSplitType('equal');
      const eligibleIds = members
        .filter((m) => isMemberEligibleForExpense(m, defaultDate).eligible)
        .map((m) => m.id);
      setSelectedIds(eligibleIds);
      setOverrideIds([]);
      setExactInputs({});
    }
  }, [open, editingExpense, currentMember, members, tripStartDate, tripEndDate]);

  const eligibilityByMember = useMemo(() => {
    const map = new Map<
      string,
      { eligible: boolean; reason: 'active' | 'late_joiner' | 'early_exit' }
    >();
    for (const m of members) {
      map.set(m.id, isMemberEligibleForExpense(m, expenseDate || tripStartDate));
    }
    return map;
  }, [members, expenseDate, tripStartDate]);

  const handleDateChange = (nextDate: string) => {
    setExpenseDate(nextDate);
    if (!editingExpense) {
      const eligibleIds = members
        .filter((m) => isMemberEligibleForExpense(m, nextDate).eligible)
        .map((m) => m.id);
      setSelectedIds(eligibleIds);
      setOverrideIds([]);
    }
  };

  const parsedAmountMinor = useMemo(() => {
    const num = Number(amountInput);
    if (!amountInput.trim() || !Number.isFinite(num) || num <= 0) return 0;
    try {
      return toMinor(num);
    } catch {
      return 0;
    }
  }, [amountInput]);

  const equalPreviewMap = useMemo(() => {
    const map = new Map<string, number>();
    if (parsedAmountMinor > 0 && selectedIds.length > 0) {
      const allocated = allocateEqualSplit(parsedAmountMinor, selectedIds);
      for (const item of allocated) {
        map.set(item.memberId, item.shareMinor);
      }
    }
    return map;
  }, [parsedAmountMinor, selectedIds]);

  const exactValidation = useMemo(() => {
    if (splitType !== 'exact') {
      return { valid: true, sumMinor: parsedAmountMinor, differenceMinor: 0 };
    }
    const shares = selectedIds.map((id) => {
      const val = Number(exactInputs[id] || '0');
      return {
        memberId: id,
        shareMinor: Number.isFinite(val) && val >= 0 ? Math.round(val * 100) : -1,
      };
    });
    return validateExactSplit(parsedAmountMinor, shares);
  }, [splitType, selectedIds, exactInputs, parsedAmountMinor]);

  const toggleMemberSelection = (member: Member) => {
    const elig = eligibilityByMember.get(member.id);
    const isSelected = selectedIds.includes(member.id);

    if (!elig?.eligible && !isAdmin) {
      return;
    }

    if (isSelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== member.id));
      setOverrideIds((prev) => prev.filter((id) => id !== member.id));
    } else {
      setSelectedIds((prev) => [...prev, member.id]);
      if (!elig?.eligible && isAdmin) {
        setOverrideIds((prev) => (prev.includes(member.id) ? prev : [...prev, member.id]));
      }
    }
  };

  const handleSwitchSplitType = (nextType: SplitType) => {
    setSplitType(nextType);
    if (nextType === 'exact' && parsedAmountMinor > 0 && selectedIds.length > 0) {
      const allocated = allocateEqualSplit(parsedAmountMinor, selectedIds);
      const nextInputs: Record<string, string> = {};
      for (const item of allocated) {
        nextInputs[item.memberId] = String(fromMinor(item.shareMinor));
      }
      setExactInputs(nextInputs);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Enter an expense title.');
      return;
    }
    if (parsedAmountMinor <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!paidByMemberId) {
      setError('Select who paid for this expense.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one person to split this expense among.');
      return;
    }

    let finalSplits: Array<{ memberId: string; shareMinor: number; isAdminOverride: boolean }>;

    if (splitType === 'equal') {
      const allocated = allocateEqualSplit(parsedAmountMinor, selectedIds);
      finalSplits = allocated.map((s) => ({
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride:
          overrideIds.includes(s.memberId) ||
          !(eligibilityByMember.get(s.memberId)?.eligible ?? true),
      }));
    } else {
      if (!exactValidation.valid) {
        setError(
          `Exact split amounts must sum to ${formatMoney(parsedAmountMinor, currency)} (difference: ${formatMoney(exactValidation.differenceMinor, currency)}).`
        );
        return;
      }
      finalSplits = selectedIds.map((memberId) => ({
        memberId,
        shareMinor: Math.round(Number(exactInputs[memberId] || '0') * 100),
        isAdminOverride:
          overrideIds.includes(memberId) ||
          !(eligibilityByMember.get(memberId)?.eligible ?? true),
      }));
    }

    setSaving(true);
    try {
      await onSave({
        expenseId: editingExpense?.id ?? null,
        title: title.trim(),
        amountMinor: parsedAmountMinor,
        category,
        expenseDate: normalizeExpenseDateIso(expenseDate),
        paidByMemberId,
        splitType,
        isFixedUpfront,
        createdByMemberId: currentMember?.id ?? null,
        splits: finalSplits,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save expense.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingExpense ? 'Edit expense' : 'Add shared expense'}
      subtitle="Automatic late-joiner & early-exit filtering with exact minor-unit rounding."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
          <FormField id="exp-title" label="Expense description" className="sm:col-span-7">
            <input
              id="exp-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Jaipur Dinner, Cab to Pushkar"
              className={INPUT_CLASS}
            />
          </FormField>

          <FormField id="exp-amount" label={`Amount (${currency})`} className="sm:col-span-5">
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono-num text-slate-500 dark:text-neutral-400">
                {currencySymbol}
              </span>
              <input
                id="exp-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className={`${INPUT_CLASS} pl-8 font-mono-num`}
              />
            </div>
          </FormField>
        </div>

        {/* Category Selector */}
        <div>
          <span className="block text-xs font-medium text-slate-700 dark:text-neutral-300 mb-1.5">
            Category
          </span>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5" role="group" aria-label="Expense category">
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat.value;
              return (
                <button
                  key={cat.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(cat.value)}
                  className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white dark:bg-neutral-900 text-slate-700 dark:text-neutral-300 border-slate-200 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField id="exp-date" label="Expense date">
            <input
              id="exp-date"
              type="date"
              value={expenseDate}
              onChange={(e) => handleDateChange(e.target.value)}
              className={`${INPUT_CLASS} font-mono-num`}
            />
          </FormField>

          <FormField id="exp-payer" label="Paid by">
            <select
              id="exp-payer"
              value={paidByMemberId}
              onChange={(e) => setPaidByMemberId(e.target.value)}
              className={INPUT_CLASS}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.id === currentMember?.id ? '(You)' : ''}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        {/* Fixed / Upfront Toggle + Split Mode */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isFixedUpfront}
              onChange={(e) => setIsFixedUpfront(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 dark:border-neutral-600 text-indigo-600 focus:ring-indigo-500"
            />
            Fixed / upfront cost (hotel, tickets, rental)
          </label>

          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-neutral-900 rounded-lg"
            role="group"
            aria-label="Split type"
          >
            <button
              type="button"
              aria-pressed={splitType === 'equal'}
              onClick={() => handleSwitchSplitType('equal')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                splitType === 'equal'
                  ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
              }`}
            >
              Equal split
            </button>
            <button
              type="button"
              aria-pressed={splitType === 'exact'}
              onClick={() => handleSwitchSplitType('exact')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                splitType === 'exact'
                  ? 'bg-white dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 shadow-xs'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
              }`}
            >
              Exact amounts
            </button>
          </div>
        </div>

        <ExpenseSplitList
          members={members}
          currency={currency}
          isAdmin={isAdmin}
          splitType={splitType}
          selectedIds={selectedIds}
          parsedAmountMinor={parsedAmountMinor}
          eligibilityByMember={eligibilityByMember}
          equalPreviewMap={equalPreviewMap}
          exactInputs={exactInputs}
          exactValidation={exactValidation}
          onToggleMember={toggleMemberSelection}
          onExactInputChange={(memberId, val) =>
            setExactInputs((prev) => ({ ...prev, [memberId]: val }))
          }
        />

        {error && (
          <p
            role="alert"
            className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 rounded-lg px-3 py-2"
          >
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-neutral-200 bg-white dark:bg-neutral-900 border border-slate-300 dark:border-neutral-700 hover:bg-slate-50 dark:hover:bg-neutral-800 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || (splitType === 'exact' && !exactValidation.valid)}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg whitespace-nowrap"
          >
            {saving ? 'Saving...' : editingExpense ? 'Update expense' : 'Save expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
