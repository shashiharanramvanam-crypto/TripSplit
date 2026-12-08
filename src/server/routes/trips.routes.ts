import { Router, type Request, type Response } from 'express';
import { signGuestToken } from '../auth.ts';
import { geocodeLocationServer } from '../geocoder.ts';
import { tripRepository } from '../repository.ts';
import { StoreError } from '../store.ts';
import { requireAdminAccess, resolveCaller } from '../middleware/authGuard.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import { buildInvitePreview, evaluateTripAccess } from '../../lib/auth/access.ts';
import type { TripRealtimeHub } from '../realtime.ts';

export function createTripsRouter(realtime: TripRealtimeHub): Router {
  const router = Router();

  // Create Trip
  router.post('/api/trips', async (req: Request, res: Response) => {
    try {
      const { user } = await resolveCaller(req);
      const body = { ...(req.body ?? {}) };

      if (
        typeof body.origin === 'string' &&
        (typeof body.originLat !== 'number' || typeof body.originLng !== 'number')
      ) {
        const geo = await geocodeLocationServer(body.origin);
        if (geo.lat !== null && geo.lng !== null) {
          body.originLat = geo.lat;
          body.originLng = geo.lng;
        }
      }
      if (
        typeof body.destination === 'string' &&
        (typeof body.destinationLat !== 'number' || typeof body.destinationLng !== 'number')
      ) {
        const geo = await geocodeLocationServer(body.destination);
        if (geo.lat !== null && geo.lng !== null) {
          body.destinationLat = geo.lat;
          body.destinationLng = geo.lng;
        }
      }

      const visibility = user && body.visibility !== 'guest' ? 'private' : 'guest';
      const adminName = String(body.adminName ?? user?.displayName ?? '').trim();

      const result = await tripRepository.createTrip({
        ...body,
        adminName,
        ownerUserId: user?.id ?? null,
        visibility,
      });

      const guestToken = !user
        ? signGuestToken(result.bundle.trip.id, result.adminMember.id)
        : undefined;

      res.status(201).json({ ...result, guestToken });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Load Trip or Safe Invite Preview by Join Code
  router.get('/api/trips/:joinCode', async (req: Request, res: Response) => {
    try {
      const bundle = await tripRepository.findByJoinCode(req.params.joinCode);
      if (!bundle) {
        return res.status(404).json({
          error: 'Trip not found. Check your join code or invite link.',
          code: 'TRIP_NOT_FOUND',
        });
      }

      const { caller } = await resolveCaller(req);
      const decision = evaluateTripAccess(bundle, caller);

      if (!decision.allowed) {
        const msg =
          decision.reason === 'INVITE_REVOKED'
            ? 'This invite link is no longer active. Ask a Trip Admin for a fresh invite link.'
            : 'This trip is private to its members. Sign in with an invited account or open an active invite link.';
        return res.status(403).json({
          error: msg,
          code: decision.reason,
          joinCode: bundle.trip.joinCode,
        });
      }

      if (decision.mode === 'invite_preview') {
        return res.json(buildInvitePreview(bundle, caller.inviteToken!));
      }

      return res.json(bundle);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  // Update Trip Status (Close / Reopen)
  router.patch('/api/trips/:tripId/status', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const status = req.body?.status === 'closed' ? 'closed' : 'active';
      const bundle = await tripRepository.setTripStatus(req.params.tripId, status);
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Revocable Invite Controls (Trip Admin only on private trips)
  router.patch('/api/trips/:tripId/invite', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const inviteEnabled = Boolean(req.body?.inviteEnabled);
      const bundle = await tripRepository.updateInviteSettings(req.params.tripId, {
        inviteEnabled,
      });
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/trips/:tripId/invite/rotate', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateInviteSettings(req.params.tripId, {
        rotateToken: true,
      });
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // Member Endpoints
  router.post('/api/trips/:tripId/members', async (req: Request, res: Response) => {
    try {
      const existing = await tripRepository.findById(req.params.tripId);
      if (!existing) {
        throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
      }

      const { user, caller } = await resolveCaller(req);
      const decision = evaluateTripAccess(existing, caller);
      if (!decision.allowed) {
        throw new StoreError(
          decision.reason === 'INVITE_REVOKED'
            ? 'This invite link has been paused or revoked by a Trip Admin.'
            : 'A valid invite link is required to join this private trip.',
          403,
          decision.reason
        );
      }

      const { name, joinedAt } = req.body ?? {};
      const finalName = String(name ?? user?.displayName ?? '').trim();
      const result = await tripRepository.joinTrip(req.params.tripId, finalName, joinedAt, {
        userId: user?.id ?? null,
        isGuest: !user,
      });

      const guestToken = !user
        ? signGuestToken(result.bundle.trip.id, result.member.id)
        : undefined;

      realtime.broadcastTripUpdate(result.bundle.trip.joinCode, result.bundle.trip.routeVersion);
      res.status(201).json({ ...result, guestToken });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post(
    '/api/trips/:tripId/members/:memberId/claim',
    async (req: Request, res: Response) => {
      try {
        const { user, caller } = await resolveCaller(req);
        if (!user) {
          throw new StoreError(
            'Sign in to link this traveler profile to your account.',
            401,
            'UNAUTHORIZED'
          );
        }
        const existing = await tripRepository.findById(req.params.tripId);
        if (!existing) throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
        if (
          existing.trip.visibility === 'private' &&
          caller.guestSession?.memberId !== req.params.memberId
        ) {
          throw new StoreError('Unable to verify guest profile ownership.', 403, 'FORBIDDEN');
        }
        const bundle = await tripRepository.claimGuestMember(
          req.params.tripId,
          req.params.memberId,
          user.id
        );
        realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
        res.json(bundle);
      } catch (err) {
        handleApiError(res, err);
      }
    }
  );

  router.patch('/api/trips/:tripId/members/:memberId', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateMember(
        req.params.tripId,
        req.params.memberId,
        req.body ?? {}
      );
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  return router;
}
