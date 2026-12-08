/**
 * In-memory session token holder for TripSplit.
 * Keeps bearer access tokens and trip-scoped guest tokens strictly in JS memory
 * (never persisted to localStorage or sessionStorage).
 */

let accessToken: string | null = null;
const guestTokensByTripId = new Map<string, string>();
const guestTokensByJoinCode = new Map<string, string>();

export function setAccessToken(token: string | null): void {
  accessToken = token && token.trim() ? token.trim() : null;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setGuestToken(tripId: string, joinCode: string, token: string): void {
  if (!token) return;
  guestTokensByTripId.set(tripId, token);
  guestTokensByJoinCode.set(joinCode.trim().toUpperCase(), token);
}

export function getGuestTokenForTrip(tripIdOrJoinCode: string): string | null {
  return (
    guestTokensByTripId.get(tripIdOrJoinCode) ??
    guestTokensByJoinCode.get(tripIdOrJoinCode.trim().toUpperCase()) ??
    null
  );
}

export function clearAllSessions(): void {
  accessToken = null;
}
