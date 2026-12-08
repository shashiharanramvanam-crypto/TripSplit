import 'dotenv/config';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';
import { StoreError } from './src/server/store.ts';
import { isSupabaseConfigured, tripRepository } from './src/server/repository.ts';
import { geocodeLocationServer } from './src/server/geocoder.ts';
import { fetchExplorePlacesServer } from './src/server/explorePlaces.ts';
import { getFallbackSuggestions } from './src/lib/suggestions/fallback.ts';
import {
  AuthError,
  extractBearerFromHeader,
  signGuestToken,
  signInWithEmail,
  signUpWithEmail,
  verifyBearerToken,
  verifyGuestToken,
} from './src/server/auth.ts';
import {
  buildInvitePreview,
  canPerformAdminAction,
  evaluateTripAccess,
  type TripCallerContext,
} from './src/lib/auth/access.ts';
import type { AuthUser, ExploreCategory, StopSuggestion, TravelMode, TripBundle } from './src/types/trip.ts';

const PORT = Number(process.env.PORT) || 3000;
const distPath = path.resolve(process.cwd(), 'dist');
const isProd =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && fs.existsSync(distPath));

// Server-side Gemini client (strictly optional; falls back gracefully when absent)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Room-based WebSocket hub for real-time multi-user sync
const tripRooms = new Map<string, Set<WebSocket>>();

function broadcastTripUpdate(joinCode: string, routeVersion: number) {
  const key = joinCode.toUpperCase();
  const sockets = tripRooms.get(key);
  if (!sockets) return;
  const msg = JSON.stringify({
    type: 'trip:updated',
    joinCode: key,
    routeVersion,
    timestamp: new Date().toISOString(),
  });
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function broadcastPresence(joinCode: string) {
  const key = joinCode.toUpperCase();
  const sockets = tripRooms.get(key);
  if (!sockets) return;
  const count = sockets.size;
  const msg = JSON.stringify({
    type: 'presence',
    joinCode: key,
    activeConnections: count,
  });
  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function handleError(res: Response, err: unknown) {
  if (err instanceof AuthError) {
    return res.status(err.status).json({ error: err.message, code: 'AUTH_ERROR' });
  }
  if (err instanceof StoreError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }
  console.error('[TripSplit API Error]', err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
}

async function resolveCaller(req: Request): Promise<{
  user: AuthUser | null;
  caller: TripCallerContext;
}> {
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

async function requireMemberAccess(req: Request, tripId: string): Promise<{
  bundle: TripBundle;
  user: AuthUser | null;
  caller: TripCallerContext;
}> {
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

async function requireAdminAccess(req: Request, tripId: string): Promise<{
  bundle: TripBundle;
  user: AuthUser | null;
  caller: TripCallerContext;
}> {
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // 1. Health Endpoint
  app.get('/api/health', async (_req: Request, res: Response) => {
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
  app.post('/api/demo/launch', async (req: Request, res: Response) => {
    try {
      const reset = Boolean(req.body?.reset);
      const bundle = await tripRepository.launchOrResetDemo(reset);
      if (reset) {
        broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      }
      res.json({ joinCode: bundle.trip.joinCode, bundle });
    } catch (err) {
      handleError(res, err);
    }
  });

  // 2b. Server-side Google Maps Platform Geocoding Proxy (avoids CORS trap CF1)
  app.get('/api/geocode', async (req: Request, res: Response) => {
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
      handleError(res, err);
    }
  });

  // 2c. User Account Authentication & Personal Dashboard Endpoints
  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    try {
      const { email, password, displayName } = req.body ?? {};
      const result = await signUpWithEmail(
        String(email ?? ''),
        String(password ?? ''),
        String(displayName ?? '')
      );
      res.status(201).json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      const result = await signInWithEmail(String(email ?? ''), String(password ?? ''));
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/auth/me', async (req: Request, res: Response) => {
    try {
      const { user } = await resolveCaller(req);
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated', code: 'UNAUTHORIZED' });
      }
      res.json({ user });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.get('/api/my-trips', async (req: Request, res: Response) => {
    try {
      const { user } = await resolveCaller(req);
      if (!user) {
        return res.status(401).json({ error: 'Sign in to view your trips.', code: 'UNAUTHORIZED' });
      }
      const trips = await tripRepository.listTripsForUser(user.id);
      res.json({ trips });
    } catch (err) {
      handleError(res, err);
    }
  });

  // 3. Trip CRUD & Collaboration Endpoints
  app.post('/api/trips', async (req: Request, res: Response) => {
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
      handleError(res, err);
    }
  });

  app.get('/api/trips/:joinCode', async (req: Request, res: Response) => {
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

      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/trips/:tripId/status', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const status = req.body?.status === 'closed' ? 'closed' : 'active';
      const bundle = await tripRepository.setTripStatus(req.params.tripId, status);
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 3b. Revocable Invite Controls (Trip Admin only on private trips)
  app.patch('/api/trips/:tripId/invite', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const inviteEnabled = Boolean(req.body?.inviteEnabled);
      const bundle = await tripRepository.updateInviteSettings(req.params.tripId, {
        inviteEnabled,
      });
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/trips/:tripId/invite/rotate', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateInviteSettings(req.params.tripId, {
        rotateToken: true,
      });
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 4. Member Endpoints
  app.post('/api/trips/:tripId/members', async (req: Request, res: Response) => {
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

      broadcastTripUpdate(result.bundle.trip.joinCode, result.bundle.trip.routeVersion);
      res.status(201).json({ ...result, guestToken });
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/trips/:tripId/members/:memberId/claim', async (req: Request, res: Response) => {
    try {
      const { user, caller } = await resolveCaller(req);
      if (!user) {
        throw new StoreError('Sign in to link this traveler profile to your account.', 401, 'UNAUTHORIZED');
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
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/trips/:tripId/members/:memberId', async (req: Request, res: Response) => {
    try {
      await requireAdminAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateMember(req.params.tripId, req.params.memberId, req.body ?? {});
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 5. Atomic Multi-Stop Route Endpoints
  app.post('/api/trips/:tripId/stops/insert', async (req: Request, res: Response) => {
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
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.status(201).json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.post('/api/trips/:tripId/stops/reorder', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const { expectedVersion, orderedStopIds } = req.body ?? {};
      const bundle = await tripRepository.reorderStopsAtomic(
        req.params.tripId,
        Number(expectedVersion),
        Array.isArray(orderedStopIds) ? orderedStopIds : []
      );
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/trips/:tripId/stops/:stopId', async (req: Request, res: Response) => {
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
      const bundle = await tripRepository.updateStopDetails(req.params.tripId, req.params.stopId, patch);
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/trips/:tripId/stops/:stopId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const expectedVersion = Number(req.query.expectedVersion ?? req.body?.expectedVersion);
      const bundle = await tripRepository.deleteStopAtomic(req.params.tripId, expectedVersion, req.params.stopId);
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.patch('/api/trips/:tripId/legs/:legId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const bundle = await tripRepository.updateLegMode(
        req.params.tripId,
        req.params.legId,
        req.body?.travelMode as TravelMode
      );
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 6. Atomic Expense Endpoints
  app.post('/api/trips/:tripId/expenses', async (req: Request, res: Response) => {
    try {
      const ctx = await requireMemberAccess(req, req.params.tripId);
      const hasOverride =
        Array.isArray(req.body?.splits) &&
        req.body.splits.some((s: { isAdminOverride?: boolean }) => Boolean(s?.isAdminOverride));
      if (hasOverride && !canPerformAdminAction(ctx.bundle, ctx.caller)) {
        throw new StoreError(
          'Only a Trip Admin can apply a late-joiner or early-exit override.',
          403,
          'ADMIN_REQUIRED'
        );
      }
      const bundle = await tripRepository.upsertExpenseAtomic(req.params.tripId, req.body);
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.status(201).json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  app.delete('/api/trips/:tripId/expenses/:expenseId', async (req: Request, res: Response) => {
    try {
      await requireMemberAccess(req, req.params.tripId);
      const bundle = await tripRepository.deleteExpense(req.params.tripId, req.params.expenseId);
      broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.json(bundle);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 6b. Explore Places Proxy (Google Maps Places API New, lazy per-category)
  const ALLOWED_EXPLORE_CATEGORIES = new Set<ExploreCategory>([
    'attractions',
    'food',
    'cafes',
    'stays',
  ]);

  app.get('/api/explore/places', async (req: Request, res: Response) => {
    const stopName = String(req.query.stopName ?? '').trim();
    const rawCat = String(req.query.category ?? 'attractions').trim().toLowerCase() as ExploreCategory;
    const category: ExploreCategory = ALLOWED_EXPLORE_CATEGORIES.has(rawCat) ? rawCat : 'attractions';
    const wider = String(req.query.wider ?? '') === 'true';

    if (!stopName) {
      return res.status(400).json({ error: 'stopName query parameter is required' });
    }

    const rawLat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const rawLng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const lat =
      rawLat !== null && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
    const lng =
      rawLng !== null && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : null;

    try {
      const result = await fetchExplorePlacesServer({
        stopName,
        category,
        lat,
        lng,
        wider,
      });
      if (result.quotaExceeded) {
        return res.status(429).json(result);
      }
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  // 7. Stop Suggestions Endpoint (Gemini with 5s timeout + deterministic fallback)
  app.post('/api/suggestions', async (req: Request, res: Response) => {
    const stopName = String(req.body?.stopName ?? '').trim();
    const nextStopName = req.body?.nextStopName ? String(req.body.nextStopName).trim() : undefined;
    const travelMode = req.body?.travelMode as TravelMode | undefined;

    if (!stopName) {
      return res.status(400).json({ error: 'stopName is required' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    }

    try {
      const prompt = [
        `Provide practical group-travel recommendations for "${stopName}".`,
        nextStopName
          ? `The group travels next to "${nextStopName}" by ${travelMode || 'car'}. Include a brief estimated travel time note.`
          : '',
        'Return concise, specific places to visit (3-4 items), local food must-tries (3 items), and one practical group travel tip.',
      ]
        .filter(Boolean)
        .join(' ');

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 5000)
      );

      const genPromise = ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              placesToVisit: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              localFood: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              travelTip: {
                type: Type.STRING,
              },
              estimatedTravelTime: {
                type: Type.STRING,
              },
            },
            required: ['placesToVisit', 'localFood', 'travelTip'],
          },
        },
      });

      const response = await Promise.race([genPromise, timeoutPromise]);
      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as Partial<StopSuggestion>;

      if (
        Array.isArray(parsed.placesToVisit) &&
        parsed.placesToVisit.length > 0 &&
        Array.isArray(parsed.localFood) &&
        parsed.localFood.length > 0 &&
        typeof parsed.travelTip === 'string' &&
        parsed.travelTip.trim()
      ) {
        const result: StopSuggestion = {
          placesToVisit: parsed.placesToVisit.slice(0, 5),
          localFood: parsed.localFood.slice(0, 4),
          travelTip: parsed.travelTip.trim(),
          estimatedTravelTime: parsed.estimatedTravelTime?.trim() || undefined,
          source: 'gemini',
        };
        return res.json(result);
      }
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    } catch {
      return res.json(getFallbackSuggestions(stopName, nextStopName, travelMode));
    }
  });

  // 8. Vite Dev Middleware / Static Production Assets
  const httpServer = http.createServer(app);

  // Attach WebSocket server in noServer mode so non-/ws upgrades never collide with Vite middleware
  const wss = new WebSocketServer({ noServer: true });

  wss.on('error', (err) => {
    console.warn('WebSocketServer error:', err.message);
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws) => {
    let subscribedRoom: string | null = null;

    ws.on('error', () => {
      // Ignore abrupt client disconnects so they never crash the server process
    });

    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as { type?: string; joinCode?: string };
        if (parsed.type === 'subscribe' && parsed.joinCode) {
          const nextRoom = parsed.joinCode.trim().toUpperCase();
          if (subscribedRoom && subscribedRoom !== nextRoom) {
            tripRooms.get(subscribedRoom)?.delete(ws);
            broadcastPresence(subscribedRoom);
          }
          subscribedRoom = nextRoom;
          if (!tripRooms.has(nextRoom)) {
            tripRooms.set(nextRoom, new Set());
          }
          tripRooms.get(nextRoom)!.add(ws);
          ws.send(JSON.stringify({ type: 'subscribed', joinCode: nextRoom }));
          broadcastPresence(nextRoom);
        }
      } catch {
        // ignore malformed client frames
      }
    });

    ws.on('close', () => {
      if (subscribedRoom) {
        const set = tripRooms.get(subscribedRoom);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            tripRooms.delete(subscribedRoom);
          } else {
            broadcastPresence(subscribedRoom);
          }
        }
      }
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`TripSplit server running on http://0.0.0.0:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection in TripSplit server:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start TripSplit server:', err);
  process.exit(1);
});
