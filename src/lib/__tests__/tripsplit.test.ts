import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateEqualSplit,
  computeMemberAudit,
  computeMemberBalances,
  computeRawPairwiseTransferCount,
  computeTripAnalytics,
  isMemberEligibleForExpense,
  normalizeExpenseDateIso,
  simplifyDebts,
  validateExactSplit,
} from '../finance/calculator';
import { formatMoney, toMinor } from '../finance/currency';
import {
  deleteStopPure,
  insertStopBetween,
  reorderStopsPure,
} from '../route/routeOps';
import { buildRajasthanDemoBundle } from '../demo/rajasthanSeed';
import type { Expense, Member, RouteLeg, Stop } from '../../types/trip';

const baseMembers: Member[] = [
  {
    id: 'm1',
    tripId: 't1',
    name: 'Aman',
    role: 'admin',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
    isActive: true,
  },
  {
    id: 'm2',
    tripId: 't1',
    name: 'Riya',
    role: 'member',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: null,
    isActive: true,
  },
  {
    id: 'm3',
    tripId: 't1',
    name: 'Karan',
    role: 'member',
    joinedAt: '2026-12-01T00:00:00.000Z',
    leftAt: '2026-12-03T18:00:00.000Z',
    isActive: false,
  },
  {
    id: 'm4',
    tripId: 't1',
    name: 'Neha',
    role: 'member',
    joinedAt: '2026-12-04T09:00:00.000Z',
    leftAt: null,
    isActive: true,
  },
];

test('Test 1: Mid-trip joiner excluded from earlier expenses unless Admin Override is set', () => {
  const neha = baseMembers[3];
  const day2 = normalizeExpenseDateIso('2026-12-02');
  const day4 = normalizeExpenseDateIso('2026-12-04');

  assert.deepEqual(isMemberEligibleForExpense(neha, day2), {
    eligible: false,
    reason: 'late_joiner',
  });
  assert.deepEqual(isMemberEligibleForExpense(neha, day4), {
    eligible: true,
    reason: 'active',
  });

  const expenses: Expense[] = [
    {
      id: 'e1',
      tripId: 't1',
      title: 'Day 2 Dinner',
      amountMinor: 30000,
      category: 'food',
      expenseDate: day2,
      paidByMemberId: 'm1',
      splitType: 'equal',
      isFixedUpfront: false,
      createdByMemberId: 'm1',
      updatedAt: day2,
      splits: [
        { id: 's1', expenseId: 'e1', memberId: 'm1', shareMinor: 15000, isAdminOverride: false },
        { id: 's2', expenseId: 'e1', memberId: 'm2', shareMinor: 15000, isAdminOverride: false },
      ],
    },
    {
      id: 'e2',
      tripId: 't1',
      title: 'Day 2 Advance Ticket (Admin Override)',
      amountMinor: 20000,
      category: 'transport',
      expenseDate: day2,
      paidByMemberId: 'm1',
      splitType: 'equal',
      isFixedUpfront: true,
      createdByMemberId: 'm1',
      updatedAt: day2,
      splits: [
        { id: 's3', expenseId: 'e2', memberId: 'm1', shareMinor: 10000, isAdminOverride: false },
        { id: 's4', expenseId: 'e2', memberId: 'm4', shareMinor: 10000, isAdminOverride: true },
      ],
    },
  ];

  const audit = computeMemberAudit(neha, expenses);
  const byId = new Map(audit.map((a) => [a.expenseId, a]));
  assert.equal(byId.get('e1')?.status, 'EXCLUDED_LATE_JOINER');
  assert.equal(byId.get('e1')?.shareMinor, 0);
  assert.equal(byId.get('e2')?.status, 'ADMIN_OVERRIDE');
  assert.equal(byId.get('e2')?.shareMinor, 10000);
});

test('Test 2: Early leaver excluded from expenses dated after leftAt', () => {
  const karan = baseMembers[2];
  const day3Morning = '2026-12-03T10:00:00.000Z';
  const day5 = normalizeExpenseDateIso('2026-12-05');

  assert.deepEqual(isMemberEligibleForExpense(karan, day3Morning), {
    eligible: true,
    reason: 'active',
  });
  assert.deepEqual(isMemberEligibleForExpense(karan, day5), {
    eligible: false,
    reason: 'early_exit',
  });
});

test('Test 3: Partial group split affects ONLY selected participants', () => {
  const expenses: Expense[] = [
    {
      id: 'e-partial',
      tripId: 't1',
      title: 'Coffee for Two',
      amountMinor: 50000,
      category: 'food',
      expenseDate: '2026-12-04T12:00:00.000Z',
      paidByMemberId: 'm1',
      splitType: 'equal',
      isFixedUpfront: false,
      createdByMemberId: 'm1',
      updatedAt: '2026-12-04T12:00:00.000Z',
      splits: [
        { id: 'sp1', expenseId: 'e-partial', memberId: 'm1', shareMinor: 25000, isAdminOverride: false },
        { id: 'sp2', expenseId: 'e-partial', memberId: 'm2', shareMinor: 25000, isAdminOverride: false },
      ],
    },
  ];

  const balances = computeMemberBalances(baseMembers, expenses);
  const map = new Map(balances.map((b) => [b.memberId, b]));
  assert.equal(map.get('m1')?.netBalanceMinor, 25000);
  assert.equal(map.get('m2')?.netBalanceMinor, -25000);
  assert.equal(map.get('m3')?.netBalanceMinor, 0);
  assert.equal(map.get('m4')?.netBalanceMinor, 0);
});

test('Test 4: Payer included in split never owes themselves', () => {
  const expenses: Expense[] = [
    {
      id: 'e-self',
      tripId: 't1',
      title: 'Hotel',
      amountMinor: 900000,
      category: 'stay',
      expenseDate: '2026-12-01T23:59:59.999Z',
      paidByMemberId: 'm1',
      splitType: 'equal',
      isFixedUpfront: true,
      createdByMemberId: 'm1',
      updatedAt: '2026-12-01T23:59:59.999Z',
      splits: [
        { id: 'sp1', expenseId: 'e-self', memberId: 'm1', shareMinor: 300000, isAdminOverride: false },
        { id: 'sp2', expenseId: 'e-self', memberId: 'm2', shareMinor: 300000, isAdminOverride: false },
        { id: 'sp3', expenseId: 'e-self', memberId: 'm3', shareMinor: 300000, isAdminOverride: false },
      ],
    },
  ];

  const balances = computeMemberBalances(baseMembers.slice(0, 3), expenses);
  assert.equal(balances[0].paidMinor, 900000);
  assert.equal(balances[0].consumedMinor, 300000);
  assert.equal(balances[0].netBalanceMinor, 600000);
  const transfers = simplifyDebts(balances);
  assert.equal(transfers.every((t) => t.fromMemberId !== t.toMemberId), true);
  assert.equal(transfers.length, 2);
});

test('Test 5: Uneven rounding sums back to amountMinor with zero drift', () => {
  for (const [amount, ids] of [
    [100000, ['a', 'b', 'c']],
    [10000, ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']],
    [1, ['x', 'y', 'z']],
  ] as Array<[number, string[]]>) {
    const splits = allocateEqualSplit(amount, ids);
    const total = splits.reduce((acc, s) => acc + s.shareMinor, 0);
    assert.equal(total, amount);
    const shares = splits.map((s) => s.shareMinor);
    assert.ok(Math.max(...shares) - Math.min(...shares) <= 1);
  }
  assert.equal(formatMoney(33334, 'INR'), '₹333.34');
  assert.equal(formatMoney(-320000, 'INR'), '-₹3,200');
  assert.equal(toMinor(333.34), 33334);
});

test('Test 6: Circular debts simplify completely and partially', () => {
  const trio = baseMembers.slice(0, 3);
  const exactCircle: Expense[] = [
    {
      id: 'c1',
      tripId: 't1',
      title: 'A pays for B',
      amountMinor: 50000,
      category: 'other',
      expenseDate: '2026-12-01T12:00:00.000Z',
      paidByMemberId: 'm1',
      splitType: 'exact',
      isFixedUpfront: false,
      createdByMemberId: 'm1',
      updatedAt: '2026-12-01T12:00:00.000Z',
      splits: [{ id: 's1', expenseId: 'c1', memberId: 'm2', shareMinor: 50000, isAdminOverride: false }],
    },
    {
      id: 'c2',
      tripId: 't1',
      title: 'B pays for C',
      amountMinor: 50000,
      category: 'other',
      expenseDate: '2026-12-01T13:00:00.000Z',
      paidByMemberId: 'm2',
      splitType: 'exact',
      isFixedUpfront: false,
      createdByMemberId: 'm2',
      updatedAt: '2026-12-01T13:00:00.000Z',
      splits: [{ id: 's2', expenseId: 'c2', memberId: 'm3', shareMinor: 50000, isAdminOverride: false }],
    },
    {
      id: 'c3',
      tripId: 't1',
      title: 'C pays for A',
      amountMinor: 50000,
      category: 'other',
      expenseDate: '2026-12-01T14:00:00.000Z',
      paidByMemberId: 'm3',
      splitType: 'exact',
      isFixedUpfront: false,
      createdByMemberId: 'm3',
      updatedAt: '2026-12-01T14:00:00.000Z',
      splits: [{ id: 's3', expenseId: 'c3', memberId: 'm1', shareMinor: 50000, isAdminOverride: false }],
    },
  ];

  assert.equal(computeRawPairwiseTransferCount(exactCircle), 3);
  assert.equal(simplifyDebts(computeMemberBalances(trio, exactCircle)).length, 0);

  // Partial circle: A->B 500, B->C 500, C->A 200 -> A owed 300, B even 0, C owes 300 -> 1 transfer!
  const partialCircle = exactCircle.map((e) =>
    e.id === 'c3'
      ? {
          ...e,
          amountMinor: 20000,
          splits: [{ ...e.splits[0], shareMinor: 20000 }],
        }
      : e
  );
  assert.equal(computeRawPairwiseTransferCount(partialCircle), 3);
  const partialTransfers = simplifyDebts(computeMemberBalances(trio, partialCircle));
  assert.equal(partialTransfers.length, 1);
  assert.deepEqual(partialTransfers[0], {
    fromMemberId: 'm3',
    toMemberId: 'm1',
    amountMinor: 30000,
  });
});

test('Test 7: Exact split validation rejects mismatches and accepts exact sums', () => {
  const bad = validateExactSplit(10000, [
    { memberId: 'm1', shareMinor: 6000 },
    { memberId: 'm2', shareMinor: 3500 },
  ]);
  assert.equal(bad.valid, false);
  assert.equal(bad.differenceMinor, 500);

  const good = validateExactSplit(10000, [
    { memberId: 'm1', shareMinor: 6500 },
    { memberId: 'm2', shareMinor: 3500 },
  ]);
  assert.equal(good.valid, true);
  assert.equal(good.differenceMinor, 0);
});

test('Test 8: Inserting a stop (Ajmer) between Jaipur and Pushkar updates order and splits leg cleanly', () => {
  const initialStops: Stop[] = [
    { id: 's1', tripId: 't1', orderIndex: 0, name: 'Delhi', stopType: 'origin', arrivalAt: null, departureAt: null, durationText: '', notes: '', lat: null, lng: null },
    { id: 's2', tripId: 't1', orderIndex: 1, name: 'Jaipur', stopType: 'intermediate', arrivalAt: null, departureAt: null, durationText: '', notes: '', lat: null, lng: null },
    { id: 's3', tripId: 't1', orderIndex: 2, name: 'Pushkar', stopType: 'intermediate', arrivalAt: null, departureAt: null, durationText: '', notes: '', lat: null, lng: null },
    { id: 's4', tripId: 't1', orderIndex: 3, name: 'Udaipur', stopType: 'destination', arrivalAt: null, departureAt: null, durationText: '', notes: '', lat: null, lng: null },
  ];
  const initialLegs: RouteLeg[] = [
    { id: 'l1', tripId: 't1', fromStopId: 's1', toStopId: 's2', travelMode: 'train' },
    { id: 'l2', tripId: 't1', fromStopId: 's2', toStopId: 's3', travelMode: 'car' },
    { id: 'l3', tripId: 't1', fromStopId: 's3', toStopId: 's4', travelMode: 'bus' },
  ];

  const { stops, legs } = insertStopBetween(
    't1',
    initialStops,
    initialLegs,
    1,
    { id: 's-ajmer', tripId: 't1', name: 'Ajmer', arrivalAt: null, departureAt: null, durationText: '4 hrs', notes: '', lat: null, lng: null },
    'car',
    'bike'
  );

  assert.deepEqual(
    stops.map((s) => [s.name, s.orderIndex, s.stopType]),
    [
      ['Delhi', 0, 'origin'],
      ['Jaipur', 1, 'intermediate'],
      ['Ajmer', 2, 'intermediate'],
      ['Pushkar', 3, 'intermediate'],
      ['Udaipur', 4, 'destination'],
    ]
  );

  assert.deepEqual(
    legs.map((l) => [l.fromStopId, l.toStopId, l.travelMode]),
    [
      ['s1', 's2', 'train'],
      ['s2', 's-ajmer', 'car'],
      ['s-ajmer', 's3', 'bike'],
      ['s3', 's4', 'bus'],
    ]
  );
});

test('Test 9: Reordering and deleting stops preserves unchanged leg modes and updates stopTypes', () => {
  const bundle = buildRajasthanDemoBundle();
  const reordered = reorderStopsPure(
    bundle.trip.id,
    bundle.stops,
    bundle.legs,
    ['stop-delhi', 'stop-jaipur', 'stop-pushkar', 'stop-ajmer', 'stop-udaipur']
  );

  assert.equal(reordered.stops[0].stopType, 'origin');
  assert.equal(reordered.stops[4].stopType, 'destination');
  // Delhi -> Jaipur remained adjacent, so its train mode must be preserved!
  assert.equal(reordered.legs[0].travelMode, 'train');

  const afterDelete = deleteStopPure(bundle.trip.id, bundle.stops, bundle.legs, 'stop-ajmer');
  assert.equal(afterDelete.stops.length, 4);
  assert.deepEqual(
    afterDelete.stops.map((s) => s.orderIndex),
    [0, 1, 2, 3]
  );
  assert.equal(afterDelete.legs.length, 3);
});

test('Test 10: Full Section-9 Rajasthan Trip end-to-end verification', () => {
  const bundle = buildRajasthanDemoBundle();
  const analytics = computeTripAnalytics(bundle.members, bundle.expenses);

  assert.equal(analytics.totalSpendMinor, 1360000); // ₹13,600
  const byMember = new Map(analytics.memberBalances.map((b) => [b.memberId, b]));

  // Neha joined Day 4 -> only in Pushkar Scooter Rental (₹300)
  assert.equal(byMember.get('mem-neha')?.consumedMinor, 30000);
  assert.equal(byMember.get('mem-neha')?.paidMinor, 0);
  assert.equal(byMember.get('mem-neha')?.netBalanceMinor, -30000);

  // Sum of all net balances MUST be exactly 0 (zero rounding drift!)
  const netSum = analytics.memberBalances.reduce((sum, b) => sum + b.netBalanceMinor, 0);
  assert.equal(netSum, 0);

  // Simplified settlement transfers must resolve every balance to 0
  const postBalances = new Map(analytics.memberBalances.map((b) => [b.memberId, b.netBalanceMinor]));
  for (const t of analytics.simplifiedTransfers) {
    postBalances.set(t.fromMemberId, (postBalances.get(t.fromMemberId) ?? 0) + t.amountMinor);
    postBalances.set(t.toMemberId, (postBalances.get(t.toMemberId) ?? 0) - t.amountMinor);
  }
  for (const remaining of postBalances.values()) {
    assert.equal(remaining, 0);
  }
  assert.ok(analytics.simplifiedTransfers.length <= bundle.members.length - 1);
});
