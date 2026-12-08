import {
  EXPENSE_CATEGORIES,
  type AuditStatus,
  type CategoryBreakdownItem,
  type DayWiseTrendItem,
  type Expense,
  type ExpenseCategory,
  type Member,
  type MemberAuditItem,
  type MemberBalance,
  type SettlementTransfer,
  type TripAnalytics,
} from '../../types/trip.ts';

export type EligibilityReason = 'active' | 'late_joiner' | 'early_exit';

export function normalizeExpenseDateIso(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T23:59:59.999Z`;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    throw new Error(`Invalid expense date: ${dateStr}`);
  }
  return new Date(parsed).toISOString();
}

export function extractDateKey(isoStr: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(isoStr.trim());
  if (match) return match[1];
  const parsed = Date.parse(isoStr);
  if (Number.isNaN(parsed)) return isoStr.slice(0, 10);
  return new Date(parsed).toISOString().slice(0, 10);
}

export function isMemberEligibleForExpense(
  member: Member,
  expenseDateIso: string
): { eligible: boolean; reason: EligibilityReason } {
  const normalizedExpenseIso = normalizeExpenseDateIso(expenseDateIso);
  const expenseMs = Date.parse(normalizedExpenseIso);
  const joinedMs = Date.parse(member.joinedAt);

  if (Number.isNaN(expenseMs) || Number.isNaN(joinedMs)) {
    return { eligible: true, reason: 'active' };
  }

  if (expenseMs < joinedMs) {
    return { eligible: false, reason: 'late_joiner' };
  }

  if (member.leftAt !== null) {
    const leftMs = Date.parse(member.leftAt);
    if (!Number.isNaN(leftMs) && expenseMs > leftMs) {
      return { eligible: false, reason: 'early_exit' };
    }
  }

  return { eligible: true, reason: 'active' };
}

export function allocateEqualSplit(
  amountMinor: number,
  participantIds: string[]
): Array<{ memberId: string; shareMinor: number }> {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    throw new Error(`amountMinor must be a positive integer, got ${amountMinor}`);
  }

  const sortedIds = Array.from(new Set(participantIds)).sort((a, b) => a.localeCompare(b));
  if (sortedIds.length === 0) {
    throw new Error('At least one participant is required for an equal split');
  }

  const n = sortedIds.length;
  const base = Math.floor(amountMinor / n);
  const remainder = amountMinor % n;

  const result = sortedIds.map((memberId, index) => ({
    memberId,
    shareMinor: index < remainder ? base + 1 : base,
  }));

  const sum = result.reduce((acc, item) => acc + item.shareMinor, 0);
  if (sum !== amountMinor) {
    throw new Error(`Split invariant violated: ${sum} !== ${amountMinor}`);
  }

  return result;
}

export function validateExactSplit(
  amountMinor: number,
  shares: Array<{ memberId: string; shareMinor: number }>
): { valid: boolean; sumMinor: number; differenceMinor: number } {
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    return { valid: false, sumMinor: 0, differenceMinor: amountMinor };
  }

  if (shares.length === 0) {
    return { valid: false, sumMinor: 0, differenceMinor: amountMinor };
  }

  let sumMinor = 0;
  for (const item of shares) {
    if (!Number.isInteger(item.shareMinor) || item.shareMinor < 0) {
      return { valid: false, sumMinor: -1, differenceMinor: amountMinor };
    }
    sumMinor += item.shareMinor;
  }

  const differenceMinor = amountMinor - sumMinor;
  return {
    valid: differenceMinor === 0,
    sumMinor,
    differenceMinor,
  };
}

export function computeMemberBalances(members: Member[], expenses: Expense[]): MemberBalance[] {
  const paidMap = new Map<string, number>();
  const consumedMap = new Map<string, number>();

  for (const member of members) {
    paidMap.set(member.id, 0);
    consumedMap.set(member.id, 0);
  }

  for (const expense of expenses) {
    paidMap.set(
      expense.paidByMemberId,
      (paidMap.get(expense.paidByMemberId) ?? 0) + expense.amountMinor
    );
    for (const split of expense.splits) {
      consumedMap.set(split.memberId, (consumedMap.get(split.memberId) ?? 0) + split.shareMinor);
    }
  }

  return members.map((member) => {
    const paidMinor = paidMap.get(member.id) ?? 0;
    const consumedMinor = consumedMap.get(member.id) ?? 0;
    return {
      memberId: member.id,
      name: member.name,
      role: member.role,
      isActive: member.isActive,
      paidMinor,
      consumedMinor,
      netBalanceMinor: paidMinor - consumedMinor,
    };
  });
}

export function computeRawPairwiseTransferCount(expenses: Expense[]): number {
  const pairBalances = new Map<string, number>();

  for (const expense of expenses) {
    const payerId = expense.paidByMemberId;
    for (const split of expense.splits) {
      if (split.memberId === payerId || split.shareMinor <= 0) {
        continue;
      }
      // Canonical ordering: [low, high] where positive means low owes high
      const [a, b] =
        split.memberId.localeCompare(payerId) < 0
          ? [split.memberId, payerId]
          : [payerId, split.memberId];
      const key = `${a}::${b}`;
      const delta = split.memberId === a ? split.shareMinor : -split.shareMinor;
      pairBalances.set(key, (pairBalances.get(key) ?? 0) + delta);
    }
  }

  let count = 0;
  for (const net of pairBalances.values()) {
    if (net !== 0) {
      count += 1;
    }
  }
  return count;
}

export function simplifyDebts(balances: MemberBalance[]): SettlementTransfer[] {
  const creditors = balances
    .filter((b) => b.netBalanceMinor > 0)
    .map((b) => ({ memberId: b.memberId, remainingMinor: b.netBalanceMinor }))
    .sort((a, b) => b.remainingMinor - a.remainingMinor || a.memberId.localeCompare(b.memberId));

  const debtors = balances
    .filter((b) => b.netBalanceMinor < 0)
    .map((b) => ({ memberId: b.memberId, remainingMinor: -b.netBalanceMinor }))
    .sort((a, b) => b.remainingMinor - a.remainingMinor || a.memberId.localeCompare(b.memberId));

  const transfers: SettlementTransfer[] = [];
  let d = 0;
  let c = 0;

  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    const transferAmount = Math.min(debtor.remainingMinor, creditor.remainingMinor);

    if (transferAmount > 0) {
      transfers.push({
        fromMemberId: debtor.memberId,
        toMemberId: creditor.memberId,
        amountMinor: transferAmount,
      });
      debtor.remainingMinor -= transferAmount;
      creditor.remainingMinor -= transferAmount;
    }

    if (debtor.remainingMinor === 0) d += 1;
    if (creditor.remainingMinor === 0) c += 1;
  }

  return transfers;
}

export function computeMemberAudit(member: Member, expenses: Expense[]): MemberAuditItem[] {
  const sortedExpenses = [...expenses].sort(
    (a, b) => Date.parse(b.expenseDate) - Date.parse(a.expenseDate)
  );

  return sortedExpenses.map((expense) => {
    const split = expense.splits.find((s) => s.memberId === member.id);
    const paidMinor = expense.paidByMemberId === member.id ? expense.amountMinor : 0;
    const shareMinor = split ? split.shareMinor : 0;
    const netEffectMinor = paidMinor - shareMinor;

    let status: AuditStatus;
    if (split) {
      status = split.isAdminOverride ? 'ADMIN_OVERRIDE' : 'INCLUDED';
    } else {
      const eligibility = isMemberEligibleForExpense(member, expense.expenseDate);
      if (eligibility.reason === 'late_joiner') {
        status = 'EXCLUDED_LATE_JOINER';
      } else if (eligibility.reason === 'early_exit') {
        status = 'EXCLUDED_EARLY_EXIT';
      } else {
        status = 'EXCLUDED_PARTIAL_SPLIT';
      }
    }

    return {
      expenseId: expense.id,
      title: expense.title,
      category: expense.category,
      expenseDate: expense.expenseDate,
      totalAmountMinor: expense.amountMinor,
      paidByMemberId: expense.paidByMemberId,
      status,
      paidMinor,
      shareMinor,
      netEffectMinor,
      isFixedUpfront: expense.isFixedUpfront,
    };
  });
}

export function computeTripAnalytics(members: Member[], expenses: Expense[]): TripAnalytics {
  const totalSpendMinor = expenses.reduce((sum, e) => sum + e.amountMinor, 0);
  const perPersonAverageMinor =
    members.length > 0 ? Math.round(totalSpendMinor / members.length) : 0;

  const categoryTotals = new Map<ExpenseCategory, { totalMinor: number; count: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    categoryTotals.set(cat.value, { totalMinor: 0, count: 0 });
  }

  const dayMap = new Map<string, { dailyMinor: number; count: number }>();

  for (const expense of expenses) {
    const catEntry = categoryTotals.get(expense.category) ?? { totalMinor: 0, count: 0 };
    catEntry.totalMinor += expense.amountMinor;
    catEntry.count += 1;
    categoryTotals.set(expense.category, catEntry);

    const dateKey = extractDateKey(expense.expenseDate);
    const dayEntry = dayMap.get(dateKey) ?? { dailyMinor: 0, count: 0 };
    dayEntry.dailyMinor += expense.amountMinor;
    dayEntry.count += 1;
    dayMap.set(dateKey, dayEntry);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = EXPENSE_CATEGORIES.map((cat) => {
    const entry = categoryTotals.get(cat.value) ?? { totalMinor: 0, count: 0 };
    const percentage =
      totalSpendMinor > 0 ? Math.round((entry.totalMinor / totalSpendMinor) * 1000) / 10 : 0;
    return {
      category: cat.value,
      label: cat.label,
      totalMinor: entry.totalMinor,
      percentage,
      count: entry.count,
    };
  });

  const sortedDayKeys = Array.from(dayMap.keys()).sort((a, b) => a.localeCompare(b));
  let runningCumulative = 0;
  const dayWiseTrend: DayWiseTrendItem[] = sortedDayKeys.map((date) => {
    const entry = dayMap.get(date)!;
    runningCumulative += entry.dailyMinor;
    return {
      date,
      dailyMinor: entry.dailyMinor,
      cumulativeMinor: runningCumulative,
      count: entry.count,
    };
  });

  const memberBalances = computeMemberBalances(members, expenses);
  const rawTransferCount = computeRawPairwiseTransferCount(expenses);
  const simplifiedTransfers = simplifyDebts(memberBalances);

  return {
    totalSpendMinor,
    perPersonAverageMinor,
    categoryBreakdown,
    dayWiseTrend,
    memberBalances,
    rawTransferCount,
    simplifiedTransfers,
  };
}
