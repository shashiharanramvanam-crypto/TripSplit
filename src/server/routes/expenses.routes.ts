import { Router, type Request, type Response } from 'express';
import { tripRepository } from '../repository.ts';
import { StoreError } from '../store.ts';
import { requireMemberAccess } from '../middleware/authGuard.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import { canPerformAdminAction } from '../../lib/auth/access.ts';
import type { TripRealtimeHub } from '../realtime.ts';

export function createExpensesRouter(realtime: TripRealtimeHub): Router {
  const router = Router();

  router.post('/api/trips/:tripId/expenses', async (req: Request, res: Response) => {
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
      realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
      res.status(201).json(bundle);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.delete(
    '/api/trips/:tripId/expenses/:expenseId',
    async (req: Request, res: Response) => {
      try {
        await requireMemberAccess(req, req.params.tripId);
        const bundle = await tripRepository.deleteExpense(req.params.tripId, req.params.expenseId);
        realtime.broadcastTripUpdate(bundle.trip.joinCode, bundle.trip.routeVersion);
        res.json(bundle);
      } catch (err) {
        handleApiError(res, err);
      }
    }
  );

  return router;
}
