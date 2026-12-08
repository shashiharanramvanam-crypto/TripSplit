import { tripStore } from './store.ts';
import { SupabaseTripStore } from './supabaseStore.ts';
import type {
  CurrencyCode,
  ExpenseCategory,
  Member,
  MemberRole,
  SplitType,
  TravelMode,
  TripBundle,
  TripStatus,
} from '../types/trip.ts';

export interface TripRepository {
  readonly backend: 'supabase' | 'local-file-store';
  findByJoinCode(joinCode: string): Promise<TripBundle | null>;
  launchOrResetDemo(reset?: boolean): Promise<TripBundle>;
  createTrip(input: {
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
  }): Promise<{ bundle: TripBundle; adminMember: Member }>;
  joinTrip(tripId: string, name: string, joinedAtIso?: string): Promise<{ bundle: TripBundle; member: Member }>;
  updateMember(
    tripId: string,
    memberId: string,
    patch: { leftAt?: string | null; role?: MemberRole }
  ): Promise<TripBundle>;
  setTripStatus(tripId: string, status: TripStatus): Promise<TripBundle>;
  insertStopAtomic(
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
  ): Promise<TripBundle>;
  reorderStopsAtomic(
    tripId: string,
    expectedVersion: number,
    orderedStopIds: string[]
  ): Promise<TripBundle>;
  deleteStopAtomic(
    tripId: string,
    expectedVersion: number,
    stopId: string
  ): Promise<TripBundle>;
  updateStopDetails(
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
  ): Promise<TripBundle>;
  updateLegMode(tripId: string, legId: string, travelMode: TravelMode): Promise<TripBundle>;
  upsertExpenseAtomic(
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
  ): Promise<TripBundle>;
  deleteExpense(tripId: string, expenseId: string): Promise<TripBundle>;
}

function getSupabaseCredentials(): { url: string; key: string } | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (
    !url ||
    !key ||
    url.includes('your-project-id') ||
    key.includes('your-supabase-anon-key')
  ) {
    return null;
  }
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseCredentials() !== null;
}

function createRepository(): TripRepository {
  const creds = getSupabaseCredentials();
  if (creds) {
    const supa = new SupabaseTripStore(creds.url, creds.key);
    return {
      backend: 'supabase',
      findByJoinCode: (c) => supa.findByJoinCode(c),
      launchOrResetDemo: (r) => supa.launchOrResetDemo(r),
      createTrip: (i) => supa.createTrip(i),
      joinTrip: (t, n, j) => supa.joinTrip(t, n, j),
      updateMember: (t, m, p) => supa.updateMember(t, m, p),
      setTripStatus: (t, s) => supa.setTripStatus(t, s),
      insertStopAtomic: (t, p) => supa.insertStopAtomic(t, p),
      reorderStopsAtomic: (t, v, ids) => supa.reorderStopsAtomic(t, v, ids),
      deleteStopAtomic: (t, v, s) => supa.deleteStopAtomic(t, v, s),
      updateStopDetails: (t, s, p) => supa.updateStopDetails(t, s, p),
      updateLegMode: (t, l, m) => supa.updateLegMode(t, l, m),
      upsertExpenseAtomic: (t, p) => supa.upsertExpenseAtomic(t, p),
      deleteExpense: (t, e) => supa.deleteExpense(t, e),
    };
  }

  return {
    backend: 'local-file-store',
    findByJoinCode: async (c) => tripStore.findByJoinCode(c),
    launchOrResetDemo: async (r) => tripStore.launchOrResetDemo(r),
    createTrip: async (i) => tripStore.createTrip(i),
    joinTrip: async (t, n, j) => tripStore.joinTrip(t, n, j),
    updateMember: async (t, m, p) => tripStore.updateMember(t, m, p),
    setTripStatus: async (t, s) => tripStore.setTripStatus(t, s),
    insertStopAtomic: async (t, p) => tripStore.insertStopAtomic(t, p),
    reorderStopsAtomic: async (t, v, ids) => tripStore.reorderStopsAtomic(t, v, ids),
    deleteStopAtomic: async (t, v, s) => tripStore.deleteStopAtomic(t, v, s),
    updateStopDetails: async (t, s, p) => tripStore.updateStopDetails(t, s, p),
    updateLegMode: async (t, l, m) => tripStore.updateLegMode(t, l, m),
    upsertExpenseAtomic: async (t, p) => tripStore.upsertExpenseAtomic(t, p),
    deleteExpense: async (t, e) => tripStore.deleteExpense(t, e),
  };
}

export const tripRepository: TripRepository = createRepository();
