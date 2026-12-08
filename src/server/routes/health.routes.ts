import { Router, type Request, type Response } from 'express';
import { isSupabaseConfigured, tripRepository } from '../repository.ts';
import { geocodeLocationServer } from '../geocoder.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/security.ts';
import type { TripRealtimeHub } from '../realtime.ts';

export function createHealthRouter(realtime: TripRealtimeHub): Router {
  const router = Router();
  const geocodeLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 60,
    keyPrefix: 'geocode',
    message: 'Geocoding rate limit reached. Please try again in a minute.',
  });

  // 1. Health Endpoint
  router.get('/api/health', async (_req: Request, res: Response) => {
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    const authSchema = await tripRepository.checkAuthSchema().catch(() => null);
    res.json({
      ok: true,
      storage: tripRepository.backend,
      supabaseConfigured: isSupabaseConfigured(),
      supabaseServiceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
      authSchema,
      realtime: 'websocket',
      geminiConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  // 2. Demo Launch / Reset Endpoint
  router.post('/api/demo/launch', async (req: Request, res: Response) => {
    try {
      const reset = Boolean(req.body?.reset);
      const bundle = await tripRepository.launchOrResetDemo(reset);
      if (reset) {
        realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      }
      res.json({ joinCode: bundle.trip.joinCode, bundle });
    } catch (err) {
      handleApiError(res, err);
    }
  });

  // 3. Server-side Google Maps Platform Geocoding Proxy
  router.get('/api/geocode', geocodeLimiter, async (req: Request, res: Response) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        return res.json({ lat: null, lng: null });
      }
      const result = await geocodeLocationServer(q);
      if (result.quotaExceeded) {
        return res.status(429).json({ lat: null, lng: null, quotaExceeded: true });
      }
      return res.json(result);
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  return router;
}
