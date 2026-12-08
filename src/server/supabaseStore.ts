import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { allocateEqualSplit, normalizeExpenseDateIso, validateExactSplit } from '../lib/finance/calculator.ts';
import { DEMO_JOIN_CODE } from '../lib/demo/rajasthanSeed.ts';
import { lookupCityCoords, StoreError } from './store.ts';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Member,
  MemberRole,
  RouteLeg,
  SplitType,
  Stop,
  TravelMode,
  Trip,
  TripBundle,
  TripStatus,
} from '../types/trip.ts';

interface TripRow {
  id: string;
  join_code: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  base_currency: CurrencyCode;
  status: TripStatus;
  route_version: number;
  is_demo: boolean;
  visibility?: 'private' | 'guest';
  owner_user_id?: string | null;
  invite_token?: string | null;
  invite_enabled?: boolean;
  created_at: string;
}

interface MemberRow {
  id: string;
  trip_id: string;
  name: string;
  role: MemberRole;
  joined_at: string;
  left_at: string | null;
  is_active: boolean;
  user_id?: string | null;
  is_guest?: boolean;
}

interface StopRow {
  id: string;
  trip_id: string;
  order_index: number;
  name: string;
  stop_type: 'origin' | 'intermediate' | 'destination';
  arrival_at: string | null;
  departure_at: string | null;
  duration_text: string;
  notes: string;
  lat: number | null;
  lng: number | null;
}

interface LegRow {
  id: string;
  trip_id: string;
  from_stop_id: string;
  to_stop_id: string;
  travel_mode: TravelMode;
}

interface SplitRow {
  id: string;
  expense_id: string;
  member_id: string;
  share_minor: number;
  is_admin_override: boolean;
}

interface ExpenseRow {
  id: string;
  trip_id: string;
  title: string;
  amount_minor: number;
  category: ExpenseCategory;
  expense_date: string;
  paid_by_member_id: string;
  split_type: SplitType;
  is_fixed_upfront: boolean;
  created_by_member_id: string | null;
  updated_at: string;
  expense_splits?: SplitRow[];
}

function mapTrip(r: TripRow): Trip {
  return {
    id: r.id,
    joinCode: r.join_code,
    name: r.name,
    origin: r.origin,
    destination: r.destination,
    startDate: String(r.start_date).slice(0, 10),
    endDate: String(r.end_date).slice(0, 10),
    baseCurrency: r.base_currency,
    status: r.status,
    routeVersion: Number(r.route_version),
    isDemo: Boolean(r.is_demo),
    visibility: r.is_demo ? 'guest' : r.visibility ?? 'guest',
    ownerUserId: r.owner_user_id ?? null,
    inviteToken: r.invite_token ?? null,
    inviteEnabled: typeof r.invite_enabled === 'boolean' ? r.invite_enabled : true,
    createdAt: r.created_at,
  };
}

function mapMember(r: MemberRow): Member {
  return {
    id: r.id,
    tripId: r.trip_id,
    name: r.name,
    role: r.role,
    joinedAt: r.joined_at,
    leftAt: r.left_at,
    isActive: Boolean(r.is_active),
    userId: r.user_id ?? null,
    isGuest: typeof r.is_guest === 'boolean' ? r.is_guest : !r.user_id,
  };
}

function mapStop(r: StopRow): Stop {
  return {
    id: r.id,
    tripId: r.trip_id,
    orderIndex: Number(r.order_index),
    name: r.name,
    stopType: r.stop_type,
    arrivalAt: r.arrival_at,
    departureAt: r.departure_at,
    durationText: r.duration_text ?? '',
    notes: r.notes ?? '',
    lat: r.lat === null ? null : Number(r.lat),
    lng: r.lng === null ? null : Number(r.lng),
  };
}

function mapLeg(r: LegRow): RouteLeg {
  return {
    id: r.id,
    tripId: r.trip_id,
    fromStopId: r.from_stop_id,
    toStopId: r.to_stop_id,
    travelMode: r.travel_mode,
  };
}

function mapExpense(r: ExpenseRow): Expense {
  return {
    id: r.id,
    tripId: r.trip_id,
    title: r.title,
    amountMinor: Number(r.amount_minor),
    category: r.category,
    expenseDate: r.expense_date,
    paidByMemberId: r.paid_by_member_id,
    splitType: r.split_type,
    isFixedUpfront: Boolean(r.is_fixed_upfront),
    createdByMemberId: r.created_by_member_id,
    updatedAt: r.updated_at,
    splits: (r.expense_splits ?? []).map((s) => ({
      id: s.id,
      expenseId: s.expense_id,
      memberId: s.member_id,
      shareMinor: Number(s.share_minor),
      isAdminOverride: Boolean(s.is_admin_override),
    })),
  };
}

function translatePgError(err: { message?: string; code?: string } | null): never {
  const msg = err?.message ?? 'Supabase operation failed';
  if (msg.includes('CONFLICT_ROUTE_VERSION')) {
    throw new StoreError(
      'Route was updated by a teammate — refreshed to latest order',
      409,
      'CONFLICT_ROUTE_VERSION'
    );
  }
  if (msg.includes('TRIP_NOT_FOUND')) {
    throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
  }
  if (msg.includes('MIN_TWO_STOPS_REQUIRED')) {
    throw new StoreError('A trip route must have at least an origin and a destination', 400);
  }
  if (msg.includes('SPLIT_SUM_MISMATCH')) {
    throw new StoreError(msg, 400, 'SPLIT_SUM_MISMATCH');
  }
  if (err?.code === '42501' || msg.includes('permission denied')) {
    throw new StoreError(
      `Supabase permission denied (${msg}). Run the GRANT and RLS statements from supabase/schema.sql in your Supabase SQL Editor.`,
      403,
      'SUPABASE_PERMISSION_DENIED'
    );
  }
  if (err?.code === '42P01' || msg.includes('does not exist')) {
    throw new StoreError(
      `Supabase schema missing (${msg}). Run supabase/schema.sql in your Supabase SQL Editor.`,
      500,
      'SUPABASE_SCHEMA_MISSING'
    );
  }
  throw new StoreError(msg, 500, err?.code ?? 'SUPABASE_ERROR');
}

export class SupabaseTripStore {
  private client: SupabaseClient;

  constructor(url: string, key: string) {
    this.client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  private async loadBundleByTripRow(tripRow: TripRow): Promise<TripBundle> {
    const tripId = tripRow.id;
    const [membersRes, stopsRes, legsRes, expensesRes] = await Promise.all([
      this.client.from('members').select('*').eq('trip_id', tripId).order('joined_at', { ascending: true }),
      this.client.from('stops').select('*').eq('trip_id', tripId).order('order_index', { ascending: true }),
      this.client.from('route_legs').select('*').eq('trip_id', tripId),
      this.client
        .from('expenses')
        .select('*, expense_splits(*)')
        .eq('trip_id', tripId)
        .order('expense_date', { ascending: false }),
    ]);

    if (membersRes.error) translatePgError(membersRes.error);
    if (stopsRes.error) translatePgError(stopsRes.error);
    if (legsRes.error) translatePgError(legsRes.error);
    if (expensesRes.error) translatePgError(expensesRes.error);

    return {
      trip: mapTrip(tripRow),
      members: (membersRes.data as MemberRow[]).map(mapMember),
      stops: (stopsRes.data as StopRow[]).map(mapStop),
      legs: (legsRes.data as LegRow[]).map(mapLeg),
      expenses: (expensesRes.data as ExpenseRow[]).map(mapExpense),
    };
  }

  private async getBundleById(tripId: string): Promise<TripBundle> {
    const { data, error } = await this.client.from('trips').select('*').eq('id', tripId).maybeSingle();
    if (error) translatePgError(error);
    if (!data) throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
    return this.loadBundleByTripRow(data as TripRow);
  }

  async checkAuthSchema(): Promise<{
    profilesTableReady: boolean;
    tripsPrivacyColumnsReady: boolean;
    membersOwnershipColumnsReady: boolean;
  }> {
    const [profilesRes, tripsRes, membersRes] = await Promise.all([
      this.client.from('profiles').select('id').limit(1),
      this.client
        .from('trips')
        .select('visibility, owner_user_id, invite_token, invite_enabled')
        .limit(1),
      this.client.from('members').select('user_id, is_guest').limit(1),
    ]);
    // With anon key + RLS enabled on profiles, 42501 means the table exists and is properly protected
    const profilesExists =
      !profilesRes.error ||
      profilesRes.error.code === '42501' ||
      (profilesRes.error.message || '').toLowerCase().includes('permission denied');
    return {
      profilesTableReady: profilesExists,
      tripsPrivacyColumnsReady: !tripsRes.error,
      membersOwnershipColumnsReady: !membersRes.error,
    };
  }

  async findById(tripId: string): Promise<TripBundle | null> {
    const { data, error } = await this.client.from('trips').select('*').eq('id', tripId).maybeSingle();
    if (error) translatePgError(error);
    if (!data) return null;
    return this.loadBundleByTripRow(data as TripRow);
  }

  async findManyByIds(tripIds: string[]): Promise<TripBundle[]> {
    if (tripIds.length === 0) return [];
    const { data, error } = await this.client
      .from('trips')
      .select('*')
      .in('id', tripIds)
      .order('created_at', { ascending: false });
    if (error) translatePgError(error);
    const rows = (data as TripRow[]) ?? [];
    return Promise.all(rows.map((r) => this.loadBundleByTripRow(r)));
  }

  async findTripIdsForUserColumn(userId: string): Promise<string[]> {
    try {
      const [ownedRes, memRes] = await Promise.all([
        this.client.from('trips').select('id').eq('owner_user_id', userId),
        this.client.from('members').select('trip_id').eq('user_id', userId),
      ]);
      const ids = new Set<string>();
      if (!ownedRes.error && Array.isArray(ownedRes.data)) {
        for (const r of ownedRes.data as Array<{ id: string }>) ids.add(r.id);
      }
      if (!memRes.error && Array.isArray(memRes.data)) {
        for (const r of memRes.data as Array<{ trip_id: string }>) ids.add(r.trip_id);
      }
      return Array.from(ids);
    } catch {
      return [];
    }
  }

  async syncTripPrivacyColumns(
    tripId: string,
    patch: {
      visibility?: 'private' | 'guest';
      ownerUserId?: string | null;
      inviteToken?: string | null;
      inviteEnabled?: boolean;
    }
  ): Promise<void> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.visibility !== undefined) dbPatch.visibility = patch.visibility;
    if (patch.ownerUserId !== undefined) dbPatch.owner_user_id = patch.ownerUserId;
    if (patch.inviteToken !== undefined) dbPatch.invite_token = patch.inviteToken;
    if (patch.inviteEnabled !== undefined) dbPatch.invite_enabled = patch.inviteEnabled;
    if (Object.keys(dbPatch).length === 0) return;
    try {
      await this.client.from('trips').update(dbPatch).eq('id', tripId);
    } catch {
      // Safe no-op before user runs supabase/auth_privacy_migration.sql
    }
  }

  async syncMemberOwnershipColumns(
    memberId: string,
    patch: { userId?: string | null; isGuest?: boolean }
  ): Promise<void> {
    const dbPatch: Record<string, unknown> = {};
    if (patch.userId !== undefined) dbPatch.user_id = patch.userId;
    if (patch.isGuest !== undefined) dbPatch.is_guest = patch.isGuest;
    if (Object.keys(dbPatch).length === 0) return;
    try {
      await this.client.from('members').update(dbPatch).eq('id', memberId);
    } catch {
      // Safe no-op before user runs supabase/auth_privacy_migration.sql
    }
  }

  async findByJoinCode(joinCode: string): Promise<TripBundle | null> {
    const clean = joinCode.trim().toUpperCase();
    const { data, error } = await this.client
      .from('trips')
      .select('*')
      .ilike('join_code', clean)
      .maybeSingle();
    if (error) translatePgError(error);
    if (!data) return null;
    return this.loadBundleByTripRow(data as TripRow);
  }

  async launchOrResetDemo(reset = false): Promise<TripBundle> {
    const existing = await this.findByJoinCode(DEMO_JOIN_CODE);
    if (existing && !reset) {
      return existing;
    }
    if (existing && reset) {
      // Delete expenses first in case paid_by_member_id FK is RESTRICT on an older schema
      const { error: expDelErr } = await this.client.from('expenses').delete().eq('trip_id', existing.trip.id);
      if (expDelErr) translatePgError(expDelErr);
      const { error } = await this.client.from('trips').delete().eq('id', existing.trip.id);
      if (error) translatePgError(error);
    }

    // Seed canonical Section-9 Rajasthan Trip with real Postgres UUIDs
    const { data: tripRow, error: tripErr } = await this.client
      .from('trips')
      .insert({
        join_code: DEMO_JOIN_CODE,
        name: 'Rajasthan Trip',
        origin: 'Delhi',
        destination: 'Udaipur',
        start_date: '2026-12-07',
        end_date: '2026-12-12',
        base_currency: 'INR',
        status: 'active',
        route_version: 3,
        is_demo: true,
      })
      .select('*')
      .single();
    if (tripErr) translatePgError(tripErr);
    const tripId = (tripRow as TripRow).id;

    const { data: memberRows, error: memErr } = await this.client
      .from('members')
      .insert([
        { trip_id: tripId, name: 'Aman', role: 'admin', joined_at: '2026-12-07T00:00:00.000Z', left_at: null, is_active: true },
        { trip_id: tripId, name: 'Riya', role: 'member', joined_at: '2026-12-07T00:00:00.000Z', left_at: null, is_active: true },
        { trip_id: tripId, name: 'Karan', role: 'member', joined_at: '2026-12-07T00:00:00.000Z', left_at: null, is_active: true },
        { trip_id: tripId, name: 'Neha', role: 'member', joined_at: '2026-12-10T09:00:00.000Z', left_at: null, is_active: true },
      ])
      .select('*');
    if (memErr) translatePgError(memErr);
    const byName = new Map((memberRows as MemberRow[]).map((m) => [m.name, m.id]));
    const aman = byName.get('Aman')!;
    const riya = byName.get('Riya')!;
    const karan = byName.get('Karan')!;
    const neha = byName.get('Neha')!;

    const { data: stopRows, error: stopErr } = await this.client
      .from('stops')
      .insert([
        {
          trip_id: tripId,
          order_index: 0,
          name: 'Delhi',
          stop_type: 'origin',
          arrival_at: null,
          departure_at: '2026-12-07T06:05:00.000Z',
          duration_text: 'Departure',
          notes: 'Board Ajmer Shatabdi Express from New Delhi Railway Station (Platform 1).',
          lat: 28.6139,
          lng: 77.209,
        },
        {
          trip_id: tripId,
          order_index: 1,
          name: 'Jaipur',
          stop_type: 'intermediate',
          arrival_at: '2026-12-07T10:40:00.000Z',
          departure_at: '2026-12-09T09:00:00.000Z',
          duration_text: '2 nights',
          notes: 'Check into Heritage Haveli near MI Road. Cover Amber Fort, Hawa Mahal & Johari Bazaar.',
          lat: 26.9124,
          lng: 75.7873,
        },
        {
          trip_id: tripId,
          order_index: 2,
          name: 'Ajmer',
          stop_type: 'intermediate',
          arrival_at: '2026-12-09T11:30:00.000Z',
          departure_at: '2026-12-09T16:30:00.000Z',
          duration_text: '5 hrs',
          notes: 'Added mid-trip on Day 3 for Ana Sagar Lake, Dargah Sharif & Kadhi Kachori lunch.',
          lat: 26.4499,
          lng: 74.6399,
        },
        {
          trip_id: tripId,
          order_index: 3,
          name: 'Pushkar',
          stop_type: 'intermediate',
          arrival_at: '2026-12-09T17:15:00.000Z',
          departure_at: '2026-12-11T07:30:00.000Z',
          duration_text: '2 nights',
          notes: 'Neha joins on Day 4 morning! Rent scooters for sunset at Savitri Mata Temple.',
          lat: 26.4897,
          lng: 74.5511,
        },
        {
          trip_id: tripId,
          order_index: 4,
          name: 'Udaipur',
          stop_type: 'destination',
          arrival_at: '2026-12-11T13:30:00.000Z',
          departure_at: '2026-12-12T20:00:00.000Z',
          duration_text: '2 days',
          notes: 'Lake Pichola sunset boat ride, City Palace, and Ambrai Ghat farewell dinner.',
          lat: 24.5854,
          lng: 73.7125,
        },
      ])
      .select('*');
    if (stopErr) translatePgError(stopErr);
    const stopByName = new Map((stopRows as StopRow[]).map((s) => [s.name, s.id]));

    const { error: legErr } = await this.client.from('route_legs').insert([
      { trip_id: tripId, from_stop_id: stopByName.get('Delhi')!, to_stop_id: stopByName.get('Jaipur')!, travel_mode: 'train' },
      { trip_id: tripId, from_stop_id: stopByName.get('Jaipur')!, to_stop_id: stopByName.get('Ajmer')!, travel_mode: 'car' },
      { trip_id: tripId, from_stop_id: stopByName.get('Ajmer')!, to_stop_id: stopByName.get('Pushkar')!, travel_mode: 'car' },
      { trip_id: tripId, from_stop_id: stopByName.get('Pushkar')!, to_stop_id: stopByName.get('Udaipur')!, travel_mode: 'bus' },
    ]);
    if (legErr) translatePgError(legErr);

    const seedExpenses = [
      {
        title: 'Jaipur Hotel Booking',
        amountMinor: 900000,
        category: 'stay' as ExpenseCategory,
        expenseDate: '2026-12-07T23:59:59.999Z',
        paidByMemberId: aman,
        isFixedUpfront: true,
        participants: [aman, riya, karan],
      },
      {
        title: 'Jaipur Group Dinner',
        amountMinor: 240000,
        category: 'food' as ExpenseCategory,
        expenseDate: '2026-12-08T23:59:59.999Z',
        paidByMemberId: riya,
        isFixedUpfront: false,
        participants: [aman, riya, karan],
      },
      {
        title: 'Pushkar Scooter Rental',
        amountMinor: 120000,
        category: 'transport' as ExpenseCategory,
        expenseDate: '2026-12-10T23:59:59.999Z',
        paidByMemberId: karan,
        isFixedUpfront: false,
        participants: [aman, riya, karan, neha],
      },
      {
        title: 'Udaipur Boat Ride & Snacks',
        amountMinor: 100000,
        category: 'activities' as ExpenseCategory,
        expenseDate: '2026-12-11T23:59:59.999Z',
        paidByMemberId: aman,
        isFixedUpfront: false,
        participants: [aman, riya, karan],
      },
    ];

    for (const e of seedExpenses) {
      const splits = allocateEqualSplit(e.amountMinor, e.participants).map((s) => ({
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: false,
      }));
      await this.upsertExpenseAtomic(tripId, {
        expenseId: null,
        title: e.title,
        amountMinor: e.amountMinor,
        category: e.category,
        expenseDate: e.expenseDate,
        paidByMemberId: e.paidByMemberId,
        splitType: 'equal',
        isFixedUpfront: e.isFixedUpfront,
        createdByMemberId: e.paidByMemberId,
        splits,
      });
    }

    return this.getBundleById(tripId);
  }

  async createTrip(input: {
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
  }): Promise<{ bundle: TripBundle; adminMember: Member }> {
    const name = input.name.trim();
    const origin = input.origin.trim();
    const destination = input.destination.trim();
    const adminName = input.adminName.trim();
    if (!name || !origin || !destination || !adminName) {
      throw new StoreError('Trip name, origin, destination, and your name are required');
    }
    if (!input.startDate || !input.endDate || input.endDate < input.startDate) {
      throw new StoreError('End date must be on or after the start date');
    }

    const joinCode = `TRP-${crypto.randomInt(1000, 9999)}`;
    const { data: tripRow, error: tripErr } = await this.client
      .from('trips')
      .insert({
        join_code: joinCode,
        name,
        origin,
        destination,
        start_date: input.startDate,
        end_date: input.endDate,
        base_currency: input.baseCurrency,
        status: 'active',
        route_version: 1,
        is_demo: false,
      })
      .select('*')
      .single();
    if (tripErr) translatePgError(tripErr);
    const tripId = (tripRow as TripRow).id;

    const { data: adminRow, error: adminErr } = await this.client
      .from('members')
      .insert({
        trip_id: tripId,
        name: adminName,
        role: 'admin',
        joined_at: `${input.startDate}T00:00:00.000Z`,
        left_at: null,
        is_active: true,
      })
      .select('*')
      .single();
    if (adminErr) translatePgError(adminErr);

    const originFallback = lookupCityCoords(origin);
    const destFallback = lookupCityCoords(destination);
    const originCoords =
      typeof input.originLat === 'number' && typeof input.originLng === 'number'
        ? { lat: input.originLat, lng: input.originLng }
        : originFallback;
    const destCoords =
      typeof input.destinationLat === 'number' && typeof input.destinationLng === 'number'
        ? { lat: input.destinationLat, lng: input.destinationLng }
        : destFallback;

    const { data: stopRows, error: stopErr } = await this.client
      .from('stops')
      .insert([
        {
          trip_id: tripId,
          order_index: 0,
          name: origin,
          stop_type: 'origin',
          arrival_at: null,
          departure_at: `${input.startDate}T08:00:00.000Z`,
          duration_text: 'Start',
          notes: '',
          lat: originCoords.lat,
          lng: originCoords.lng,
        },
        {
          trip_id: tripId,
          order_index: 1,
          name: destination,
          stop_type: 'destination',
          arrival_at: `${input.endDate}T12:00:00.000Z`,
          departure_at: null,
          duration_text: 'Destination',
          notes: '',
          lat: destCoords.lat,
          lng: destCoords.lng,
        },
      ])
      .select('*')
      .order('order_index', { ascending: true });
    if (stopErr) translatePgError(stopErr);

    const [firstStop, secondStop] = stopRows as StopRow[];
    const { error: legErr } = await this.client.from('route_legs').insert({
      trip_id: tripId,
      from_stop_id: firstStop.id,
      to_stop_id: secondStop.id,
      travel_mode: 'car',
    });
    if (legErr) translatePgError(legErr);

    const bundle = await this.getBundleById(tripId);
    return { bundle, adminMember: mapMember(adminRow as MemberRow) };
  }

  async joinTrip(tripId: string, name: string, joinedAtIso?: string): Promise<{ bundle: TripBundle; member: Member }> {
    const cleanName = name.trim();
    if (!cleanName) throw new StoreError('Display name is required');
    const { data, error } = await this.client
      .from('members')
      .insert({
        trip_id: tripId,
        name: cleanName,
        role: 'member',
        joined_at: joinedAtIso ? new Date(joinedAtIso).toISOString() : new Date().toISOString(),
        left_at: null,
        is_active: true,
      })
      .select('*')
      .single();
    if (error) translatePgError(error);
    const bundle = await this.getBundleById(tripId);
    return { bundle, member: mapMember(data as MemberRow) };
  }

  async updateMember(
    tripId: string,
    memberId: string,
    patch: { leftAt?: string | null; role?: MemberRole }
  ): Promise<TripBundle> {
    if (patch.role === 'member') {
      const { data: admins, error: admErr } = await this.client
        .from('members')
        .select('id')
        .eq('trip_id', tripId)
        .eq('role', 'admin');
      if (admErr) translatePgError(admErr);
      const otherAdmins = (admins ?? []).filter((a: { id: string }) => a.id !== memberId);
      if (otherAdmins.length === 0) {
        throw new StoreError('Cannot demote the last Trip Admin', 400, 'LAST_ADMIN');
      }
    }

    const updateObj: Record<string, unknown> = {};
    if (patch.role !== undefined) updateObj.role = patch.role;
    if (patch.leftAt !== undefined) {
      updateObj.left_at = patch.leftAt;
      updateObj.is_active = patch.leftAt === null;
    }

    const { error } = await this.client
      .from('members')
      .update(updateObj)
      .eq('id', memberId)
      .eq('trip_id', tripId);
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async setTripStatus(tripId: string, status: TripStatus): Promise<TripBundle> {
    const { error } = await this.client.from('trips').update({ status }).eq('id', tripId);
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async insertStopAtomic(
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
    const cleanName = payload.name.trim();
    if (!cleanName) throw new StoreError('Stop name is required');
    const fallbackCoords =
      payload.lat === null || payload.lng === null ? lookupCityCoords(cleanName) : null;

    const { error } = await this.client.rpc('insert_stop_atomic', {
      p_trip_id: tripId,
      p_expected_version: payload.expectedVersion,
      p_insert_index: payload.insertAfterIndex + 1,
      p_name: cleanName,
      p_arrival_at: payload.arrivalAt,
      p_departure_at: payload.departureAt,
      p_duration_text: payload.durationText?.trim() ?? '',
      p_notes: payload.notes?.trim() ?? '',
      p_mode_before: payload.modeBefore || 'car',
      p_mode_after: payload.modeAfter || 'car',
      p_lat: payload.lat ?? fallbackCoords?.lat ?? null,
      p_lng: payload.lng ?? fallbackCoords?.lng ?? null,
    });
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async reorderStopsAtomic(
    tripId: string,
    expectedVersion: number,
    orderedStopIds: string[]
  ): Promise<TripBundle> {
    const { error } = await this.client.rpc('reorder_stops_atomic', {
      p_trip_id: tripId,
      p_expected_version: expectedVersion,
      p_ordered_stop_ids: orderedStopIds,
    });
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async deleteStopAtomic(
    tripId: string,
    expectedVersion: number,
    stopId: string
  ): Promise<TripBundle> {
    const { error } = await this.client.rpc('delete_stop_atomic', {
      p_trip_id: tripId,
      p_expected_version: expectedVersion,
      p_stop_id: stopId,
    });
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async updateStopDetails(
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
    const updateObj: Record<string, unknown> = {};
    if (patch.name !== undefined) {
      const clean = patch.name.trim();
      if (!clean) throw new StoreError('Stop name cannot be empty');
      updateObj.name = clean;
      if (patch.lat === undefined && patch.lng === undefined) {
        const coords = lookupCityCoords(clean);
        if (coords.lat !== null && coords.lng !== null) {
          updateObj.lat = coords.lat;
          updateObj.lng = coords.lng;
        }
      }
    }
    if (patch.arrivalAt !== undefined) updateObj.arrival_at = patch.arrivalAt;
    if (patch.departureAt !== undefined) updateObj.departure_at = patch.departureAt;
    if (patch.durationText !== undefined) updateObj.duration_text = patch.durationText.trim();
    if (patch.notes !== undefined) updateObj.notes = patch.notes.trim();
    if (patch.lat !== undefined) updateObj.lat = patch.lat;
    if (patch.lng !== undefined) updateObj.lng = patch.lng;

    const { error } = await this.client
      .from('stops')
      .update(updateObj)
      .eq('id', stopId)
      .eq('trip_id', tripId);
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async updateLegMode(tripId: string, legId: string, travelMode: TravelMode): Promise<TripBundle> {
    const { error } = await this.client
      .from('route_legs')
      .update({ travel_mode: travelMode })
      .eq('id', legId)
      .eq('trip_id', tripId);
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async upsertExpenseAtomic(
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
    const validation = validateExactSplit(
      payload.amountMinor,
      payload.splits.map((s) => ({ memberId: s.memberId, shareMinor: s.shareMinor }))
    );
    if (!validation.valid) {
      throw new StoreError(
        `Split total mismatch: difference of ${validation.differenceMinor} minor units`,
        400,
        'SPLIT_SUM_MISMATCH'
      );
    }

    const { error } = await this.client.rpc('upsert_expense_atomic', {
      p_expense_id: payload.expenseId || null,
      p_trip_id: tripId,
      p_title: payload.title.trim(),
      p_amount_minor: payload.amountMinor,
      p_category: payload.category,
      p_expense_date: normalizeExpenseDateIso(payload.expenseDate),
      p_paid_by_member_id: payload.paidByMemberId,
      p_split_type: payload.splitType,
      p_is_fixed_upfront: Boolean(payload.isFixedUpfront),
      p_created_by_member_id: payload.createdByMemberId,
      p_splits: payload.splits,
    });
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }

  async deleteExpense(tripId: string, expenseId: string): Promise<TripBundle> {
    const { error } = await this.client
      .from('expenses')
      .delete()
      .eq('id', expenseId)
      .eq('trip_id', tripId);
    if (error) translatePgError(error);
    return this.getBundleById(tripId);
  }
}
