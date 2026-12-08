import type { Member, TripBundle, TripInvitePreview } from '../../types/trip.ts';

export interface GuestTripSession {
  tripId: string;
  memberId: string;
}

export interface TripCallerContext {
  userId: string | null;
  guestSession: GuestTripSession | null;
  inviteToken: string | null;
}

export type TripAccessDecision =
  | { allowed: true; mode: 'full'; matchedMember: Member | null }
  | { allowed: true; mode: 'invite_preview'; matchedMember: null }
  | { allowed: false; mode: 'denied'; reason: 'PRIVATE_TRIP' | 'INVITE_REVOKED' };

function safeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function findCallerMember(
  bundle: TripBundle,
  caller: Pick<TripCallerContext, 'userId' | 'guestSession'>
): Member | null {
  if (caller.userId) {
    const byUser = bundle.members.find((m) => m.userId && m.userId === caller.userId);
    if (byUser) return byUser;
  }
  if (caller.guestSession && caller.guestSession.tripId === bundle.trip.id) {
    const byGuest = bundle.members.find((m) => m.id === caller.guestSession!.memberId);
    if (byGuest) return byGuest;
  }
  return null;
}

export function evaluateTripAccess(
  bundle: TripBundle,
  caller: TripCallerContext
): TripAccessDecision {
  const matchedMember = findCallerMember(bundle, caller);

  // Demo trips and explicit guest trips remain open for zero-friction collaboration
  if (bundle.trip.isDemo || bundle.trip.visibility !== 'private') {
    return { allowed: true, mode: 'full', matchedMember };
  }

  // Private account-backed trips require verified membership (authenticated user or scoped guest member)
  if (matchedMember) {
    return { allowed: true, mode: 'full', matchedMember };
  }

  // Non-member presenting a valid, active revocable invite token receives ONLY safe header preview
  if (caller.inviteToken) {
    const activeToken = bundle.trip.inviteToken;
    const enabled = bundle.trip.inviteEnabled !== false;
    if (enabled && activeToken && safeStringEqual(caller.inviteToken.trim(), activeToken)) {
      return { allowed: true, mode: 'invite_preview', matchedMember: null };
    }
    return { allowed: false, mode: 'denied', reason: 'INVITE_REVOKED' };
  }

  return { allowed: false, mode: 'denied', reason: 'PRIVATE_TRIP' };
}

export function canPerformAdminAction(
  bundle: TripBundle,
  caller: Pick<TripCallerContext, 'userId' | 'guestSession'>
): boolean {
  // Demo and quick guest trips allow flexible testing/collaboration
  if (bundle.trip.isDemo || bundle.trip.visibility !== 'private') {
    return true;
  }
  const member = findCallerMember(bundle, caller);
  return Boolean(member && member.role === 'admin' && member.isActive);
}

export function buildInvitePreview(
  bundle: TripBundle,
  inviteToken: string
): TripInvitePreview {
  return {
    access: 'invite_preview',
    inviteToken,
    trip: {
      id: bundle.trip.id,
      joinCode: bundle.trip.joinCode,
      name: bundle.trip.name,
      origin: bundle.trip.origin,
      destination: bundle.trip.destination,
      startDate: bundle.trip.startDate,
      endDate: bundle.trip.endDate,
      baseCurrency: bundle.trip.baseCurrency,
      status: bundle.trip.status,
      visibility: bundle.trip.visibility,
      memberCount: bundle.members.length,
    },
  };
}

export function parseJoinInput(raw: string): { joinCode: string; inviteToken: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { joinCode: '', inviteToken: null };

  try {
    if (trimmed.includes('://') || trimmed.startsWith('/trip/')) {
      const url = new URL(trimmed.startsWith('/') ? `https://local.invalid${trimmed}` : trimmed);
      const match = /\/trip\/([A-Za-z0-9_-]+)/i.exec(url.pathname);
      const invite = url.searchParams.get('invite')?.trim() || null;
      return {
        joinCode: match ? match[1].toUpperCase() : '',
        inviteToken: invite,
      };
    }
  } catch {
    // Fall through to regex parser
  }

  const pathMatch = /\/trip\/([A-Za-z0-9_-]+)/i.exec(trimmed);
  const inviteMatch = /[?&]invite=([A-Za-z0-9_-]+)/i.exec(trimmed);
  if (pathMatch) {
    return {
      joinCode: pathMatch[1].toUpperCase(),
      inviteToken: inviteMatch ? inviteMatch[1] : null,
    };
  }

  const codeOnly = trimmed.replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
  return { joinCode: codeOnly, inviteToken: null };
}
