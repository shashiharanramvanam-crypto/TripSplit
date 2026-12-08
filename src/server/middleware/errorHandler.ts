import type { NextFunction, Request, Response } from 'express';
import { AuthError } from '../auth.ts';
import { StoreError } from '../store.ts';

export function handleApiError(res: Response, err: unknown): Response {
  if (err instanceof AuthError) {
    return res.status(err.status).json({ error: err.message, code: 'AUTH_ERROR' });
  }
  if (err instanceof StoreError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }
  console.error('[TripSplit API Error]', err);
  return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' });
}

/**
 * Express JSON parse error handler so malformed JSON bodies return a clean 400.
 */
export function jsonSyntaxErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (
    err instanceof SyntaxError &&
    typeof (err as { status?: number }).status === 'number' &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({ error: 'Invalid JSON request payload.', code: 'INVALID_JSON' });
    return;
  }
  next(err);
}
