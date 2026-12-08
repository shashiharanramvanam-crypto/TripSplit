import { Router, type Request, type Response } from 'express';
import { signInWithEmail, signUpWithEmail } from '../auth.ts';
import { tripRepository } from '../repository.ts';
import { resolveCaller } from '../middleware/authGuard.ts';
import { handleApiError } from '../middleware/errorHandler.ts';
import { createRateLimiter } from '../middleware/security.ts';

export interface AuthRouterOptions {
  rateLimitMax?: number;
}

export function createAuthRouter(options?: AuthRouterOptions): Router {
  const router = Router();
  const authLimiter = createRateLimiter({
    windowMs: 60_000,
    max: options?.rateLimitMax ?? 25,
    keyPrefix: 'auth',
    message: 'Too many authentication attempts. Please wait a minute and try again.',
  });

  router.post('/api/auth/signup', authLimiter, async (req: Request, res: Response) => {
    try {
      const { email, password, displayName } = req.body ?? {};
      const result = await signUpWithEmail(
        String(email ?? ''),
        String(password ?? ''),
        String(displayName ?? '')
      );
      res.status(201).json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body ?? {};
      const result = await signInWithEmail(String(email ?? ''), String(password ?? ''));
      res.json(result);
    } catch (err) {
      handleApiError(res, err);
    }
  });

  router.get('/api/auth/me', async (req: Request, res: Response) => {
    try {
      const { user } = await resolveCaller(req);
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated', code: 'UNAUTHORIZED' });
      }
      return res.json({ user });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  router.get('/api/my-trips', async (req: Request, res: Response) => {
    try {
      const { user } = await resolveCaller(req);
      if (!user) {
        return res.status(401).json({ error: 'Sign in to view your trips.', code: 'UNAUTHORIZED' });
      }
      const trips = await tripRepository.listTripsForUser(user.id);
      return res.json({ trips });
    } catch (err) {
      return handleApiError(res, err);
    }
  });

  return router;
}
