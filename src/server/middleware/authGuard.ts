import type { Request } from 'express';
import {
  extractBearerFromHeader,
  verifyBearerToken,
  verifyGuestToken,
} from '../auth.ts';
import { tripRepository } from '../repository.ts';
import { StoreError } from '../store.ts';
import {
  canPerformAdminAction,
  evaluateTripAccess,
  type TripCallerContext,
} from '../../lib/auth/access.ts';
import type { AuthUser, TripBundle } from '../../types/trip.ts';

export interface ResolvedCaller {
  user: AuthUser | null;
  caller: TripCallerContext;
}

export interface AuthorizedTripContext extends ResolvedCaller {
  bundle: TripBundle;
}

export async function resolveCaller(req: Request): Promise<ResolvedCaller> {
  const bearer = extractBearerFromHeader(req.headers.authorization);
  const user = await verifyBearerToken(bearer);
  const rawGuest =
    typeof req.headers['x-guest-token'] === 'string' ? req.headers['x-guest-token'] : null;
  const guestSession = verifyGuestToken(rawGuest);
  const inviteToken =
    typeof req.query.invite === 'string' && req.query.invite.trim()
      ? req.query.invite.trim()
      : typeof req.body?.inviteToken === 'string' && req.body.inviteToken.trim()
        ? req.body.inviteToken.trim()
        : null;

  return {
    user,
    caller: {
      userId: user?.id ?? null,
      guestSession,
      inviteToken,
    },
  };
}

export async function requireMemberAccess(
  req: Request,
  tripId: string
): Promise<AuthorizedTripContext> {
  const bundle = await tripRepository.findById(tripId);
  if (!bundle) {
    throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
  }
  const { user, caller } = await resolveCaller(req);
  const decision = evaluateTripAccess(bundle, caller);
  if (!decision.allowed || decision.mode !== 'full') {
    throw new StoreError(
      'This trip is private to its members. Sign in or join with a valid invite link.',
      403,
      'PRIVATE_TRIP'
    );
  }
  return { bundle, user, caller };
}

export async function requireAdminAccess(
  req: Request,
  tripId: string
): Promise<AuthorizedTripContext> {
  const ctx = await requireMemberAccess(req, tripId);
  if (!canPerformAdminAction(ctx.bundle, ctx.caller)) {
    throw new StoreError(
      'Only a Trip Admin can perform this action on a private trip.',
      403,
      'ADMIN_REQUIRED'
    );
  }
  return ctx;
}
