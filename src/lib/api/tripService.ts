import type {
  AuthUser,
  CurrencyCode,
  ExpenseCategory,
  ExploreCategory,
  ExplorePlacesResponse,
  Member,
  MemberRole,
  MyTripSummary,
  SplitType,
  StopSuggestion,
  TravelMode,
  TripBundle,
  TripInvitePreview,
  TripStatus,
  TripVisibility,
} from '../../types/trip';
import { notifyMapsQuotaExceeded } from '../maps/quota';
import {
  getAccessToken,
  getGuestTokenForTrip,
  setGuestToken,
} from '../auth/sessionMemory';
import { parseJoinInput } from '../auth/access';

export class RouteConflictError extends Error {
  constructor(message = 'Route was updated by a teammate — refreshed to latest order') {
    super(message);
    this.name = 'RouteConflictError';
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function buildAuthHeaders(url: string): Record<string, string> {
  const headers: Record<string, string> = {};
  const token = getAccessToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const tripMatch = /\/api\/trips\/([^/?#]+)/i.exec(url);
  if (tripMatch) {
    const tripKey = decodeURIComponent(tripMatch[1]);
    const guestTok = getGuestTokenForTrip(tripKey);
    if (guestTok) {
      headers['X-Guest-Token'] = guestTok;
    }
  }
  return headers;
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(url),
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 409 || data?.code === 'CONFLICT_ROUTE_VERSION') {
      throw new RouteConflictError(data?.error);
    }
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data?.code);
  }
  return data as T;
}

export function extractJoinCode(input: string): string {
  return parseJoinInput(input).joinCode;
}

export { parseJoinInput };

export interface AuthResponse {
  status: 'signed_in' | 'confirm_email';
  accessToken?: string;
  user?: AuthUser;
  message?: string;
}

export async function authSignUp(payload: {
  email: string;
  password: string;
  displayName: string;
}): Promise<AuthResponse> {
  return requestJson('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function authSignIn(payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchMyTrips(): Promise<MyTripSummary[]> {
  const data = await requestJson<{ trips: MyTripSummary[] }>('/api/my-trips');
  return data.trips ?? [];
}

export async function launchOrResetDemoTrip(reset = false): Promise<{ joinCode: string; bundle: TripBundle }> {
  return requestJson('/api/demo/launch', {
    method: 'POST',
    body: JSON.stringify({ reset }),
  });
}

export async function createTrip(payload: {
  name: string;
  origin: string;
  destination: string;
  originLat?: number | null;
  originLng?: number | null;
  destinationLat?: number | null;
  destinationLng?: number | null;
  startDate: string;
  endDate: string;
  baseCurrency: CurrencyCode;
  adminName: string;
  visibility?: TripVisibility;
}): Promise<{ bundle: TripBundle; adminMember: Member; guestToken?: string }> {
  const res = await requestJson<{ bundle: TripBundle; adminMember: Member; guestToken?: string }>(
    '/api/trips',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  if (res.guestToken) {
    setGuestToken(res.bundle.trip.id, res.bundle.trip.joinCode, res.guestToken);
  }
  return res;
}

export async function getTripBundleByJoinCode(
  joinCode: string,
  inviteToken?: string | null
): Promise<TripBundle> {
  const result = await getTripOrPreviewByJoinCode(joinCode, inviteToken);
  if (result.kind !== 'bundle') {
    throw new ApiError('Join this private trip via invite link to open it.', 403, 'PRIVATE_TRIP');
  }
  return result.bundle;
}

export async function getTripOrPreviewByJoinCode(
  joinCode: string,
  inviteToken?: string | null
): Promise<{ kind: 'bundle'; bundle: TripBundle } | { kind: 'preview'; preview: TripInvitePreview }> {
  const clean = encodeURIComponent(extractJoinCode(joinCode));
  const qs = inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : '';
  const data = await requestJson<TripBundle | TripInvitePreview>(`/api/trips/${clean}${qs}`);
  if ('access' in data && data.access === 'invite_preview') {
    return { kind: 'preview', preview: data };
  }
  return { kind: 'bundle', bundle: data as TripBundle };
}

export async function joinTripAsMember(
  tripId: string,
  name: string,
  joinedAt?: string,
  inviteToken?: string | null
): Promise<{ bundle: TripBundle; member: Member; guestToken?: string }> {
  const res = await requestJson<{ bundle: TripBundle; member: Member; guestToken?: string }>(
    `/api/trips/${tripId}/members`,
    {
      method: 'POST',
      body: JSON.stringify({ name, joinedAt, inviteToken: inviteToken ?? undefined }),
    }
  );
  if (res.guestToken) {
    setGuestToken(res.bundle.trip.id, res.bundle.trip.joinCode, res.guestToken);
  }
  return res;
}

export async function claimGuestMemberProfile(
  tripId: string,
  memberId: string
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/members/${memberId}/claim`, {
    method: 'POST',
  });
}

export async function setTripInviteEnabled(
  tripId: string,
  inviteEnabled: boolean
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/invite`, {
    method: 'PATCH',
    body: JSON.stringify({ inviteEnabled }),
  });
}

export async function rotateTripInviteLink(tripId: string): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/invite/rotate`, {
    method: 'POST',
  });
}

export async function updateMemberStatus(
  tripId: string,
  memberId: string,
  patch: { leftAt?: string | null; role?: MemberRole }
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/members/${memberId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function setTripStatus(tripId: string, status: TripStatus): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function insertStopAtomic(
  tripId: string,
  payload: {
    expectedVersion: number;
    insertAfterIndex: number;
    name: string;
    arrivalAt: string | null;
    departureAt: string | null;
    durationText: string;
    notes: string;
    modeBefore: TravelMode;
    modeAfter: TravelMode;
    lat: number | null;
    lng: number | null;
  }
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/stops/insert`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function reorderStopsAtomic(
  tripId: string,
  expectedVersion: number,
  orderedStopIds: string[]
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/stops/reorder`, {
    method: 'POST',
    body: JSON.stringify({ expectedVersion, orderedStopIds }),
  });
}

export async function deleteStopAtomic(
  tripId: string,
  expectedVersion: number,
  stopId: string
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/stops/${stopId}?expectedVersion=${expectedVersion}`, {
    method: 'DELETE',
  });
}

export async function updateStopDetails(
  tripId: string,
  stopId: string,
  patch: {
    name?: string;
    arrivalAt?: string | null;
    departureAt?: string | null;
    durationText?: string;
    notes?: string;
    lat?: number | null;
    lng?: number | null;
  }
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/stops/${stopId}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function updateLegMode(
  tripId: string,
  legId: string,
  travelMode: TravelMode
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/legs/${legId}`, {
    method: 'PATCH',
    body: JSON.stringify({ travelMode }),
  });
}

export async function upsertExpenseAtomic(
  tripId: string,
  payload: {
    expenseId?: string | null;
    title: string;
    amountMinor: number;
    category: ExpenseCategory;
    expenseDate: string;
    paidByMemberId: string;
    splitType: SplitType;
    isFixedUpfront: boolean;
    createdByMemberId: string | null;
    splits: Array<{ memberId: string; shareMinor: number; isAdminOverride: boolean }>;
  }
): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/expenses`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteExpense(tripId: string, expenseId: string): Promise<TripBundle> {
  return requestJson(`/api/trips/${tripId}/expenses/${expenseId}`, {
    method: 'DELETE',
  });
}

export async function fetchStopSuggestions(payload: {
  stopName: string;
  nextStopName?: string;
  travelMode?: TravelMode;
}): Promise<StopSuggestion> {
  return requestJson('/api/suggestions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchExplorePlaces(params: {
  stopName: string;
  category: ExploreCategory;
  lat?: number | null;
  lng?: number | null;
  wider?: boolean;
}): Promise<ExplorePlacesResponse> {
  const qs = new URLSearchParams({
    stopName: params.stopName.trim(),
    category: params.category,
  });
  if (typeof params.lat === 'number' && Number.isFinite(params.lat)) {
    qs.set('lat', String(params.lat));
  }
  if (typeof params.lng === 'number' && Number.isFinite(params.lng)) {
    qs.set('lng', String(params.lng));
  }
  if (params.wider) {
    qs.set('wider', 'true');
  }

  const res = await fetch(`/api/explore/places?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ExplorePlacesResponse>;

  if (res.status === 429 || data.quotaExceeded) {
    notifyMapsQuotaExceeded();
    return {
      category: params.category,
      places: [],
      source: 'unavailable',
      widerUsed: Boolean(params.wider),
      quotaExceeded: true,
    };
  }

  if (!res.ok) {
    throw new Error(data.error || `Unable to load nearby ${params.category}.`);
  }

  return {
    category: params.category,
    places: Array.isArray(data.places) ? data.places : [],
    source: data.source === 'google_places' ? 'google_places' : 'unavailable',
    widerUsed: Boolean(data.widerUsed),
    quotaExceeded: Boolean(data.quotaExceeded),
    error: data.error,
  };
}

export async function geocodeStopBestEffort(
  placeName: string
): Promise<{ lat: number | null; lng: number | null }> {
  const query = placeName.trim();
  if (!query) return { lat: null, lng: null };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (res.status === 429) {
      notifyMapsQuotaExceeded();
      return { lat: null, lng: null };
    }
    if (!res.ok) return { lat: null, lng: null };
    const data = (await res.json()) as {
      lat?: number | null;
      lng?: number | null;
      quotaExceeded?: boolean;
    };
    if (data.quotaExceeded) {
      notifyMapsQuotaExceeded();
    }
    if (
      typeof data.lat === 'number' &&
      typeof data.lng === 'number' &&
      Number.isFinite(data.lat) &&
      Number.isFinite(data.lng)
    ) {
      return { lat: data.lat, lng: data.lng };
    }
    return { lat: null, lng: null };
  } catch {
    return { lat: null, lng: null };
  }
}

export type SyncStatus = 'connecting' | 'live' | 'reconnecting';

export function subscribeToTripChanges(
  joinCode: string,
  onChange: () => void,
  onStatusChange: (status: SyncStatus, activeConnections?: number) => void,
  tripId?: string
): () => void {
  let ws: WebSocket | null = null;
  let closedByClient = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const triggerDebouncedChange = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onChange();
    }, 150);
  };

  const connect = () => {
    if (closedByClient || typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    onStatusChange('connecting');

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      onStatusChange('reconnecting');
      reconnectTimer = setTimeout(connect, 2500);
      return;
    }

    ws.onopen = () => {
      const normalizedCode = joinCode.toUpperCase();
      const authToken = getAccessToken();
      const guestToken =
        (tripId ? getGuestTokenForTrip(tripId) : null) ?? getGuestTokenForTrip(normalizedCode);
      ws?.send(
        JSON.stringify({
          type: 'subscribe',
          joinCode: normalizedCode,
          authToken: authToken || undefined,
          guestToken: guestToken || undefined,
        })
      );
      onStatusChange('live');
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          activeConnections?: number;
        };
        if (msg.type === 'trip:updated') {
          triggerDebouncedChange();
        } else if (msg.type === 'presence') {
          onStatusChange('live', msg.activeConnections);
        }
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (closedByClient) return;
      onStatusChange('reconnecting');
      reconnectTimer = setTimeout(connect, 2500);
    };

    ws.onerror = () => {
      ws?.close();
    };
  };

  connect();

  return () => {
    closedByClient = true;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (debounceTimer) clearTimeout(debounceTimer);
    if (ws) {
      ws.close();
      ws = null;
    }
  };
}
