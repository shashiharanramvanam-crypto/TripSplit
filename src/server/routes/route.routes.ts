import { Router, type Request, type Response } from 'express';
import { geocodeLocationServer } from '../geocoder.ts';
import { tripRepository } from '../repository.ts';
import { requireMemberAccess } from '../middleware/authGuard.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import type { TripRealtimeHub } from '../realtime.ts';
import type { TravelMode } from '../../types/trip.ts';

export function createRouteRouter(realtime: TripRealtimeHub): Router {
  const router = Router();

  router.post('/api/trips/:tripId/stops/insert', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const body = { ...(req.body ?? {}) };
      if (
        typeof body.name === 'string' &&
        (typeof body.lat !== 'number' || typeof body.lng !== 'number')
      ) {
        const geo = await geocodeLocationServer(body.name);
        if (geo.lat !== null && geo.lng !== null) {
          body.lat = geo.lat;
          body.lng = geo.lng;
        }
      }
      const bundle = await tripRepository.insertStopAtomic(req.params.tripId, body);
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.status(201).json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/trips/:tripId/stops/reorder', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const { expectedVersion, orderedStopIds } = req.body ?? {};
      const bundle = await tripRepository.reorderStopsAtomic(
        req.params.tripId,
        Number(expectedVersion),
        Array.isArray(orderedStopIds) ? orderedStopIds : []
      );
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/api/trips/:tripId/stops/:stopId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const patch = { ...(req.body ?? {}) };
      if (
        typeof patch.name === 'string' &&
        patch.name.trim() &&
        typeof patch.lat !== 'number' &&
        typeof patch.lng !== 'number'
      ) {
        const geo = await geocodeLocationServer(patch.name);
        if (geo.lat !== null && geo.lng !== null) {
          patch.lat = geo.lat;
          patch.lng = geo.lng;
        }
      }
      const bundle = await tripRepository.updateStopDetails(
        req.params.tripId,
        req.params.stopId,
        patch
      );
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete('/api/trips/:tripId/stops/:stopId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const expectedVersion = Number(req.query.expectedVersion ?? req.body?.expectedVersion);
      const bundle = await tripRepository.deleteStopAtomic(
        req.params.tripId,
        expectedVersion,
        req.params.stopId
      );
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.patch('/api/trips/:tripId/legs/:legId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateLegMode(
        req.params.tripId,
        req.params.legId,
        req.body?.travelMode as TravelMode
      );
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  return router;
}
