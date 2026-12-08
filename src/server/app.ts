import express, { type Express } from 'express';
import { TripRealtimeHub } from './realtime.ts';
import { securityHeaders } from './middleware/security.ts';
import { jsonSyntaxErrorHandler } from './middleware/errorHandler.ts';
import { createHealthRouter } from './routes/health.routes.ts';
import { createAuthRouter } from './routes/auth.routes.ts';
import { createTripsRouter } from './routes/trips.routes.ts';
import { createRouteRouter } from './routes/route.routes.ts';
import { createExpensesRouter } from './routes/expenses.routes.ts';
import { createExploreRouter } from './routes/explore.routes.ts';

export interface CreateAppOptions {
  authRateLimitMax?: number;
}

export interface TripSplitApp {
  app: Express;
  realtime: TripRealtimeHub;
}

/**
 * Composes the TripSplit Express application and WebSocket hub without
 * binding to a network port so both server.ts and integration tests share it.
 */
export function createApp(options?: CreateAppOptions): TripSplitApp {
  const app = express();
  const realtime = new TripRealtimeHub();

  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '256kb' }));
  app.use(jsonSyntaxErrorHandler);

  app.use(createHealthRouter(realtime));
  app.use(createAuthRouter({ rateLimitMax: options?.authRateLimitMax }));
  app.use(createTripsRouter(realtime));
  app.use(createRouteRouter(realtime));
  app.use(createExpensesRouter(realtime));
  app.use(createExploreRouter());

  return { app, realtime };
}
