import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInvitePreview,
  canPerformAdminAction,
  evaluateTripAccess,
  parseJoinInput,
} from '../auth/access.ts';
import { signGuestToken, verifyGuestToken } from '../../server/auth.ts';
import type { TripBundle } from '../../types/trip.ts';

function makePrivateBundle(overrides?: Partial<TripBundle['trip']>): TripBundle {
  return {
    trip: {
      id: 'trip-priv-1',
      joinCode: 'PRV-9001',
      name: 'Spiti Valley Private Expedition',
      origin: 'Shimla',
      destination: 'Kaza',
      startDate: '2026-08-01',
      endDate: '2026-08-08',
      baseCurrency: 'INR',
      status: 'active',
      routeVersion: 1,
      isDemo: false,
      visibility: 'private',
      ownerUserId: 'user-admin',
      inviteToken: 'inv_active_token_123456',
      inviteEnabled: true,
      createdAt: '2026-07-01T10:00:00.000Z',
      ...overrides,
    },
    members: [
      {
        id: 'mem-admin',
        tripId: 'trip-priv-1',
        userId: 'user-admin',
        isGuest: false,
        name: 'Aman',
        role: 'admin',
        joinedAt: '2026-07-01T10:00:00.000Z',
        leftAt: null,
        isActive: true,
      },
      {
        id: 'mem-member',
        tripId: 'trip-priv-1',
        userId: 'user-member',
        isGuest: false,
        name: 'Riya',
        role: 'member',
        joinedAt: '2026-07-02T10:00:00.000Z',
        leftAt: null,
        isActive: true,
      },
      {
        id: 'mem-guest',
        tripId: 'trip-priv-1',
        userId: null,
        isGuest: true,
        name: 'Kabir',
        role: 'member',
        joinedAt: '2026-07-03T10:00:00.000Z',
        leftAt: null,
        isActive: true,
      },
    ],
    stops: [
      {
        id: 'stop-1',
        tripId: 'trip-priv-1',
        name: 'Shimla',
        orderIndex: 0,
        stopType: 'origin',
        arrivalAt: null,
        departureAt: null,
        durationText: '1 night',
        notes: 'Secret hotel pin 4912',
        lat: 31.1048,
        lng: 77.1734,
      },
    ],
    legs: [],
    expenses: [
      {
        id: 'exp-1',
        tripId: 'trip-priv-1',
        title: 'Private SUV booking',
        amountMinor: 2500000,
        category: 'transport',
        expenseDate: '2026-08-01',
        paidByMemberId: 'mem-admin',
        splitType: 'equal',
        isFixedUpfront: true,
        createdByMemberId: 'mem-admin',
        updatedAt: '2026-07-01T11:00:00.000Z',
        splits: [],
      },
    ],
  };
}

test('private trip denies unauthenticated non-member without invite token', () => {
  const bundle = makePrivateBundle();
  const decision = evaluateTripAccess(bundle, {
    userId: null,
    guestSession: null,
    inviteToken: null,
  });
  assert.deepEqual(decision, { allowed: false, mode: 'denied', reason: 'PRIVATE_TRIP' });
});

test('private trip denies authenticated non-member without invite token', () => {
  const bundle = makePrivateBundle();
  const decision = evaluateTripAccess(bundle, {
    userId: 'user-stranger',
    guestSession: null,
    inviteToken: null,
  });
  assert.deepEqual(decision, { allowed: false, mode: 'denied', reason: 'PRIVATE_TRIP' });
});

test('private trip returns invite_preview only for valid active invite token', () => {
  const bundle = makePrivateBundle();
  const decision = evaluateTripAccess(bundle, {
    userId: null,
    guestSession: null,
    inviteToken: 'inv_active_token_123456',
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.mode, 'invite_preview');

  const preview = buildInvitePreview(bundle, 'inv_active_token_123456');
  assert.equal(preview.access, 'invite_preview');
  assert.equal(preview.trip.name, 'Spiti Valley Private Expedition');
  assert.equal(preview.trip.memberCount, 3);
  // Ensure private stops, expenses, and member lists are never included in preview
  assert.equal('expenses' in preview, false);
  assert.equal('stops' in preview, false);
  assert.equal('members' in preview, false);
});

test('paused or rotated invite link returns INVITE_REVOKED while existing members keep access', () => {
  const pausedBundle = makePrivateBundle({ inviteEnabled: false });

  const outsiderWithOldToken = evaluateTripAccess(pausedBundle, {
    userId: null,
    guestSession: null,
    inviteToken: 'inv_active_token_123456',
  });
  assert.deepEqual(outsiderWithOldToken, {
    allowed: false,
    mode: 'denied',
    reason: 'INVITE_REVOKED',
  });

  const existingMember = evaluateTripAccess(pausedBundle, {
    userId: 'user-member',
    guestSession: null,
    inviteToken: null,
  });
  assert.equal(existingMember.allowed, true);
  assert.equal(existingMember.mode, 'full');

  const existingGuest = evaluateTripAccess(pausedBundle, {
    userId: null,
    guestSession: { tripId: 'trip-priv-1', memberId: 'mem-guest' },
    inviteToken: null,
  });
  assert.equal(existingGuest.allowed, true);
  assert.equal(existingGuest.mode, 'full');
});

test('wrong invite token returns INVITE_REVOKED', () => {
  const bundle = makePrivateBundle();
  const decision = evaluateTripAccess(bundle, {
    userId: null,
    guestSession: null,
    inviteToken: 'inv_old_revoked_token',
  });
  assert.deepEqual(decision, { allowed: false, mode: 'denied', reason: 'INVITE_REVOKED' });
});

test('guest session token for another trip cannot access private trip', () => {
  const bundle = makePrivateBundle();
  const decision = evaluateTripAccess(bundle, {
    userId: null,
    guestSession: { tripId: 'trip-other-999', memberId: 'mem-guest' },
    inviteToken: null,
  });
  assert.deepEqual(decision, { allowed: false, mode: 'denied', reason: 'PRIVATE_TRIP' });
});

test('admin actions are enforced strictly on private trips and open on demo/guest trips', () => {
  const privateBundle = makePrivateBundle();
  assert.equal(
    canPerformAdminAction(privateBundle, { userId: 'user-admin', guestSession: null }),
    true
  );
  assert.equal(
    canPerformAdminAction(privateBundle, { userId: 'user-member', guestSession: null }),
    false
  );
  assert.equal(
    canPerformAdminAction(privateBundle, {
      userId: null,
      guestSession: { tripId: 'trip-priv-1', memberId: 'mem-guest' },
    }),
    false
  );

  const guestBundle = makePrivateBundle({ visibility: 'guest' });
  assert.equal(canPerformAdminAction(guestBundle, { userId: null, guestSession: null }), true);
});

test('parseJoinInput handles bare codes, paths, and full revocable invite URLs', () => {
  assert.deepEqual(parseJoinInput('raj-demo'), { joinCode: 'RAJ-DEMO', inviteToken: null });
  assert.deepEqual(parseJoinInput('/trip/trp-4821?invite=inv_abc123'), {
    joinCode: 'TRP-4821',
    inviteToken: 'inv_abc123',
  });
  assert.deepEqual(parseJoinInput('https://tripsplit.app/trip/PRV-9001?invite=inv_tok_77&ref=wa'), {
    joinCode: 'PRV-9001',
    inviteToken: 'inv_tok_77',
  });
});

test('signed guest tokens verify cleanly and reject tampered tokens', () => {
  const token = signGuestToken('trip-priv-1', 'mem-guest');
  const verified = verifyGuestToken(token);
  assert.deepEqual(verified, { tripId: 'trip-priv-1', memberId: 'mem-guest' });

  // Tamper signature
  const tampered = `${token.slice(0, -4)}AAAA`;
  assert.equal(verifyGuestToken(tampered), null);
  assert.equal(verifyGuestToken('not-a-token'), null);
});
