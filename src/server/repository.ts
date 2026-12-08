import { tripStore, StoreError } from './store.ts';
import { SupabaseTripStore } from './supabaseStore.ts';
import { generateInviteToken, privacyMetaStore } from './privacyMeta.ts';
import type {
  CurrencyCode,
  ExpenseCategory,
  Member,
  MemberRole,
  MyTripSummary,
  SplitType,
  TravelMode,
  TripBundle,
  TripStatus,
  TripVisibility,
} from '../types/trip.ts';

export interface TripRepository {
  readonly backend: 'supabase' | 'local-file-store';
  checkAuthSchema(): Promise<{
    profilesTableReady: boolean;
    tripsPrivacyColumnsReady: boolean;
    membersOwnershipColumnsReady: boolean;
  } | null>;
  findByJoinCode(joinCode: string): Promise<TripBundle | null>;
  findById(tripId: string): Promise<TripBundle | null>;
  listTripsForUser(userId: string): Promise<MyTripSummary[]>;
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
    ownerUserId?: string | null;
    visibility?: TripVisibility;
  }): Promise<{ bundle: TripBundle; adminMember: Member }>;
  joinTrip(
    tripId: string,
    name: string,
    joinedAtIso?: string,
    opts?: { userId?: string | null; isGuest?: boolean }
  ): Promise<{ bundle: TripBundle; member: Member }>;
  claimGuestMember(tripId: string, memberId: string, userId: string): Promise<TripBundle>;
  updateInviteSettings(
    tripId: string,
    patch: { inviteEnabled?: boolean; rotateToken?: boolean }
  ): Promise<TripBundle>;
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

function toMyTripSummary(bundle: TripBundle, userId: string): MyTripSummary {
  const member = bundle.members.find((m) => m.userId === userId);
  const role: MemberRole =
    member?.role ?? (bundle.trip.ownerUserId === userId ? 'admin' : 'member');
  return {
    id: bundle.trip.id,
    joinCode: bundle.trip.joinCode,
    name: bundle.trip.name,
    origin: bundle.trip.origin,
    destination: bundle.trip.destination,
    startDate: bundle.trip.startDate,
    endDate: bundle.trip.endDate,
    baseCurrency: bundle.trip.baseCurrency,
    status: bundle.trip.status,
    visibility: bundle.trip.visibility,
    role,
    memberCount: bundle.members.length,
    stopCount: bundle.stops.length,
    inviteEnabled: bundle.trip.inviteEnabled !== false,
    createdAt: bundle.trip.createdAt,
  };
}

function createRepository(): TripRepository {
  const creds = getSupabaseCredentials();
  const supa = creds ? new SupabaseTripStore(creds.url, creds.key) : null;

  const findByIdRaw = async (tripId: string): Promise<TripBundle | null> => {
    const raw = supa ? await supa.findById(tripId) : tripStore.findById(tripId);
    return raw ? privacyMetaStore.applyToBundle(raw) : null;
  };

  return {
    backend: supa ? 'supabase' : 'local-file-store',

    checkAuthSchema: async () => (supa ? supa.checkAuthSchema() : null),

    findByJoinCode: async (c) => {
      const raw = supa ? await supa.findByJoinCode(c) : tripStore.findByJoinCode(c);
      return raw ? privacyMetaStore.applyToBundle(raw) : null;
    },

    findById: findByIdRaw,

    listTripsForUser: async (userId) => {
      const sidecarIds = privacyMetaStore.listTripIdsForUser(userId);
      const dbIds = supa ? await supa.findTripIdsForUserColumn(userId) : [];
      const uniqueIds = Array.from(new Set([...sidecarIds, ...dbIds]));
      if (uniqueIds.length === 0) return [];

      const rawBundles = supa
        ? await supa.findManyByIds(uniqueIds)
        : tripStore.findManyByIds(uniqueIds);

      return rawBundles
        .map((b) => privacyMetaStore.applyToBundle(b))
        .filter((b) => !b.trip.isDemo)
        .filter(
          (b) =>
            b.trip.ownerUserId === userId || b.members.some((m) => m.userId === userId)
        )
        .sort((a, b) => Date.parse(b.trip.createdAt) - Date.parse(a.trip.createdAt))
        .map((b) => toMyTripSummary(b, userId));
    },

    launchOrResetDemo: async (r) => {
      const raw = supa ? await supa.launchOrResetDemo(r) : tripStore.launchOrResetDemo(r);
      return privacyMetaStore.applyToBundle(raw);
    },

    createTrip: async (input) => {
      const res = supa ? await supa.createTrip(input) : tripStore.createTrip(input);
      const isPrivate = input.visibility === 'private' || Boolean(input.ownerUserId);
      const visibility: TripVisibility = isPrivate ? 'private' : 'guest';
      const inviteToken = isPrivate ? generateInviteToken() : null;

      privacyMetaStore.setTripMeta(res.bundle.trip.id, {
        visibility,
        ownerUserId: input.ownerUserId ?? null,
        inviteToken,
        inviteEnabled: true,
      });

      privacyMetaStore.setMemberMeta(res.adminMember.id, {
        tripId: res.bundle.trip.id,
        userId: input.ownerUserId ?? null,
        isGuest: !input.ownerUserId,
      });

      if (supa) {
        await Promise.all([
          supa.syncTripPrivacyColumns(res.bundle.trip.id, {
            visibility,
            ownerUserId: input.ownerUserId ?? null,
            inviteToken,
            inviteEnabled: true,
          }),
          supa.syncMemberOwnershipColumns(res.adminMember.id, {
            userId: input.ownerUserId ?? null,
            isGuest: !input.ownerUserId,
          }),
        ]);
      }

      const bundle = privacyMetaStore.applyToBundle(res.bundle);
      const adminMember =
        bundle.members.find((m) => m.id === res.adminMember.id) ?? res.adminMember;
      return { bundle, adminMember };
    },

    joinTrip: async (tripId, name, joinedAtIso, opts) => {
      const existingBundle = await findByIdRaw(tripId);
      if (!existingBundle) {
        throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
      }

      // Idempotent join: if this authenticated user is already a member, return their existing record
      if (opts?.userId) {
        const already = existingBundle.members.find((m) => m.userId === opts.userId);
        if (already) {
          return { bundle: existingBundle, member: already };
        }
      }

      const res = supa
        ? await supa.joinTrip(tripId, name, joinedAtIso)
        : tripStore.joinTrip(tripId, name, joinedAtIso);

      const userId = opts?.userId ?? null;
      const isGuest = typeof opts?.isGuest === 'boolean' ? opts.isGuest : !userId;

      privacyMetaStore.setMemberMeta(res.member.id, {
        tripId,
        userId,
        isGuest,
      });

      if (supa) {
        await supa.syncMemberOwnershipColumns(res.member.id, { userId, isGuest });
      }

      const bundle = privacyMetaStore.applyToBundle(res.bundle);
      const member = bundle.members.find((m) => m.id === res.member.id) ?? res.member;
      return { bundle, member };
    },

    claimGuestMember: async (tripId, memberId, userId) => {
      const existing = await findByIdRaw(tripId);
      if (!existing) throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
      const target = existing.members.find((m) => m.id === memberId);
      if (!target) throw new StoreError('Member not found', 404, 'MEMBER_NOT_FOUND');
      if (target.userId && target.userId !== userId) {
        throw new StoreError('This traveler profile is already linked to another account.', 403);
      }

      privacyMetaStore.setMemberMeta(memberId, { tripId, userId, isGuest: false });
      if (supa) {
        await supa.syncMemberOwnershipColumns(memberId, { userId, isGuest: false });
      }
      return privacyMetaStore.applyToBundle(existing);
    },

    updateInviteSettings: async (tripId, patch) => {
      const existing = await findByIdRaw(tripId);
      if (!existing) throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');

      let inviteToken = existing.trip.inviteToken ?? generateInviteToken();
      let inviteEnabled = existing.trip.inviteEnabled !== false;

      if (patch.rotateToken) {
        inviteToken = privacyMetaStore.rotateInviteToken(tripId);
        inviteEnabled = true;
      }
      if (typeof patch.inviteEnabled === 'boolean') {
        const updatedMeta = privacyMetaStore.setInviteEnabled(tripId, patch.inviteEnabled);
        inviteToken = updatedMeta.inviteToken ?? inviteToken;
        inviteEnabled = updatedMeta.inviteEnabled;
      }

      if (supa) {
        await supa.syncTripPrivacyColumns(tripId, { inviteToken, inviteEnabled });
      }

      return privacyMetaStore.applyToBundle(existing);
    },

    updateMember: async (t, m, p) => {
      const raw = supa ? await supa.updateMember(t, m, p) : tripStore.updateMember(t, m, p);
      return privacyMetaStore.applyToBundle(raw);
    },

    setTripStatus: async (t, s) => {
      const raw = supa ? await supa.setTripStatus(t, s) : tripStore.setTripStatus(t, s);
      return privacyMetaStore.applyToBundle(raw);
    },

    insertStopAtomic: async (t, p) => {
      const raw = supa ? await supa.insertStopAtomic(t, p) : tripStore.insertStopAtomic(t, p);
      return privacyMetaStore.applyToBundle(raw);
    },

    reorderStopsAtomic: async (t, v, ids) => {
      const raw = supa
        ? await supa.reorderStopsAtomic(t, v, ids)
        : tripStore.reorderStopsAtomic(t, v, ids);
      return privacyMetaStore.applyToBundle(raw);
    },

    deleteStopAtomic: async (t, v, s) => {
      const raw = supa ? await supa.deleteStopAtomic(t, v, s) : tripStore.deleteStopAtomic(t, v, s);
      return privacyMetaStore.applyToBundle(raw);
    },

    updateStopDetails: async (t, s, p) => {
      const raw = supa ? await supa.updateStopDetails(t, s, p) : tripStore.updateStopDetails(t, s, p);
      return privacyMetaStore.applyToBundle(raw);
    },

    updateLegMode: async (t, l, m) => {
      const raw = supa ? await supa.updateLegMode(t, l, m) : tripStore.updateLegMode(t, l, m);
      return privacyMetaStore.applyToBundle(raw);
    },

    upsertExpenseAtomic: async (t, p) => {
      const raw = supa
        ? await supa.upsertExpenseAtomic(t, p)
        : tripStore.upsertExpenseAtomic(t, p);
      return privacyMetaStore.applyToBundle(raw);
    },

    deleteExpense: async (t, e) => {
      const raw = supa ? await supa.deleteExpense(t, e) : tripStore.deleteExpense(t, e);
      return privacyMetaStore.applyToBundle(raw);
    },
  };
}

export const tripRepository: TripRepository = createRepository();
