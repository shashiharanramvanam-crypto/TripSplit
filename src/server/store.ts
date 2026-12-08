import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildRajasthanDemoBundle, DEMO_JOIN_CODE } from '../lib/demo/rajasthanSeed.ts';
import {
  deleteStopPure,
  insertStopBetween,
  normalizeStops,
  reorderStopsPure,
} from '../lib/route/routeOps.ts';
import { normalizeExpenseDateIso, validateExactSplit } from '../lib/finance/calculator.ts';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Member,
  MemberRole,
  SplitType,
  Stop,
  TravelMode,
  TripBundle,
  TripStatus,
} from '../types/trip.ts';

export class StoreError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const KNOWN_CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  delhi: { lat: 28.6139, lng: 77.209 },
  'new delhi': { lat: 28.6139, lng: 77.209 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  ajmer: { lat: 26.4499, lng: 74.6399 },
  pushkar: { lat: 26.4897, lng: 74.5511 },
  udaipur: { lat: 24.5854, lng: 73.7125 },
  jodhpur: { lat: 26.2389, lng: 73.0243 },
  jaisalmer: { lat: 26.9157, lng: 70.9083 },
  chittorgarh: { lat: 24.8887, lng: 74.6269 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  pune: { lat: 18.5204, lng: 73.8567 },
  goa: { lat: 15.2993, lng: 74.124 },
  panaji: { lat: 15.4909, lng: 73.8278 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  patna: { lat: 25.5941, lng: 85.1376 },
  varanasi: { lat: 25.3176, lng: 82.9739 },
  agra: { lat: 27.1767, lng: 78.0081 },
  manali: { lat: 32.2432, lng: 77.1892 },
  shimla: { lat: 31.1048, lng: 77.1734 },
  rishikesh: { lat: 30.0869, lng: 78.2676 },
  dehradun: { lat: 30.3165, lng: 78.0322 },
  chandigarh: { lat: 30.7333, lng: 76.7794 },
  kochi: { lat: 9.9312, lng: 76.2673 },
  munnar: { lat: 10.0889, lng: 77.0595 },
  london: { lat: 51.5072, lng: -0.1276 },
  paris: { lat: 48.8566, lng: 2.3522 },
  tokyo: { lat: 35.6762, lng: 139.6503 },
  'new york': { lat: 40.7128, lng: -74.006 },
  'san francisco': { lat: 37.7749, lng: -122.4194 },
};

export function lookupCityCoords(name: string): { lat: number | null; lng: number | null } {
  const key = name.trim().toLowerCase();
  if (KNOWN_CITY_COORDS[key]) {
    return KNOWN_CITY_COORDS[key];
  }
  const partial = Object.keys(KNOWN_CITY_COORDS).find(
    (k) => key.includes(k) || k.includes(key)
  );
  if (partial && key.length >= 3) {
    return KNOWN_CITY_COORDS[partial];
  }
  return { lat: null, lng: null };
}

interface PersistedDb {
  trips: Record<string, TripBundle>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'tripsplit-db.json');

class TripStore {
  private bundles: Map<string, TripBundle> = new Map();

  constructor() {
    this.loadFromDisk();
    if (!this.findByJoinCode(DEMO_JOIN_CODE)) {
      const demo = buildRajasthanDemoBundle();
      this.bundles.set(demo.trip.id, demo);
      this.saveToDisk();
    }
  }

  private loadFromDisk(): void {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as PersistedDb;
        if (parsed && parsed.trips && typeof parsed.trips === 'object') {
          for (const [id, bundle] of Object.entries(parsed.trips)) {
            this.bundles.set(id, bundle);
          }
        }
      }
    } catch (err) {
      console.error('Failed to read persisted trips DB, starting fresh:', err);
    }
  }

  private saveToDisk(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const payload: PersistedDb = {
        trips: Object.fromEntries(this.bundles.entries()),
      };
      const tmpFile = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(payload, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DATA_FILE);
    } catch (err) {
      console.error('Failed to persist trips DB:', err);
    }
  }

  private cloneBundle(bundle: TripBundle): TripBundle {
    const copy = structuredClone(bundle);
    copy.stops = normalizeStops(copy.stops);
    copy.expenses.sort((a, b) => Date.parse(b.expenseDate) - Date.parse(a.expenseDate));
    return copy;
  }

  private generateJoinCode(): string {
    for (let attempt = 0; attempt < 25; attempt++) {
      const num = crypto.randomInt(1000, 9999);
      const code = `TRP-${num}`;
      if (!this.findByJoinCode(code)) {
        return code;
      }
    }
    return `TRP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  }

  findByJoinCode(joinCode: string): TripBundle | null {
    const target = joinCode.trim().toUpperCase();
    for (const bundle of this.bundles.values()) {
      if (bundle.trip.joinCode.toUpperCase() === target) {
        return this.cloneBundle(bundle);
      }
    }
    return null;
  }

  findById(tripId: string): TripBundle | null {
    const bundle = this.bundles.get(tripId);
    return bundle ? this.cloneBundle(bundle) : null;
  }

  findManyByIds(tripIds: string[]): TripBundle[] {
    const out: TripBundle[] = [];
    for (const id of tripIds) {
      const b = this.bundles.get(id);
      if (b) out.push(this.cloneBundle(b));
    }
    return out;
  }

  getById(tripId: string): TripBundle {
    const bundle = this.bundles.get(tripId);
    if (!bundle) {
      throw new StoreError('Trip not found', 404, 'TRIP_NOT_FOUND');
    }
    return bundle;
  }

  launchOrResetDemo(reset = false): TripBundle {
    const existing = this.findByJoinCode(DEMO_JOIN_CODE);
    if (existing && !reset) {
      return existing;
    }
    const fresh = buildRajasthanDemoBundle();
    this.bundles.set(fresh.trip.id, fresh);
    this.saveToDisk();
    return this.cloneBundle(fresh);
  }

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
  }): { bundle: TripBundle; adminMember: Member } {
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

    const tripId = `trip_${crypto.randomUUID()}`;
    const joinCode = this.generateJoinCode();
    const nowIso = new Date().toISOString();

    const adminMember: Member = {
      id: `mem_${crypto.randomUUID()}`,
      tripId,
      name: adminName,
      role: 'admin',
      joinedAt: `${input.startDate}T00:00:00.000Z`,
      leftAt: null,
      isActive: true,
    };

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

    const originStop: Stop = {
      id: `stop_${crypto.randomUUID()}`,
      tripId,
      orderIndex: 0,
      name: origin,
      stopType: 'origin',
      arrivalAt: null,
      departureAt: `${input.startDate}T08:00:00.000Z`,
      durationText: 'Start',
      notes: '',
      lat: originCoords.lat,
      lng: originCoords.lng,
    };

    const destStop: Stop = {
      id: `stop_${crypto.randomUUID()}`,
      tripId,
      orderIndex: 1,
      name: destination,
      stopType: 'destination',
      arrivalAt: `${input.endDate}T12:00:00.000Z`,
      departureAt: null,
      durationText: 'Destination',
      notes: '',
      lat: destCoords.lat,
      lng: destCoords.lng,
    };

    const bundle: TripBundle = {
      trip: {
        id: tripId,
        joinCode,
        name,
        origin,
        destination,
        startDate: input.startDate,
        endDate: input.endDate,
        baseCurrency: input.baseCurrency,
        status: 'active',
        routeVersion: 1,
        isDemo: false,
        visibility: 'guest',
        createdAt: nowIso,
      },
      members: [adminMember],
      stops: [originStop, destStop],
      legs: [
        {
          id: `leg_${originStop.id}_${destStop.id}`,
          tripId,
          fromStopId: originStop.id,
          toStopId: destStop.id,
          travelMode: 'car',
        },
      ],
      expenses: [],
    };

    this.bundles.set(tripId, bundle);
    this.saveToDisk();
    return { bundle: this.cloneBundle(bundle), adminMember };
  }

  joinTrip(tripId: string, name: string, joinedAtIso?: string): { bundle: TripBundle; member: Member } {
    const bundle = this.getById(tripId);
    const cleanName = name.trim();
    if (!cleanName) {
      throw new StoreError('Display name is required');
    }

    const member: Member = {
      id: `mem_${crypto.randomUUID()}`,
      tripId,
      name: cleanName,
      role: 'member',
      joinedAt: joinedAtIso ? new Date(joinedAtIso).toISOString() : new Date().toISOString(),
      leftAt: null,
      isActive: true,
    };

    bundle.members.push(member);
    this.saveToDisk();
    return { bundle: this.cloneBundle(bundle), member };
  }

  updateMember(
    tripId: string,
    memberId: string,
    patch: { leftAt?: string | null; role?: MemberRole }
  ): TripBundle {
    const bundle = this.getById(tripId);
    const member = bundle.members.find((m) => m.id === memberId);
    if (!member) {
      throw new StoreError('Member not found', 404, 'MEMBER_NOT_FOUND');
    }

    if (patch.role !== undefined && patch.role !== member.role) {
      if (member.role === 'admin' && patch.role === 'member') {
        const remainingAdmins = bundle.members.filter(
          (m) => m.id !== memberId && m.role === 'admin'
        );
        if (remainingAdmins.length === 0) {
          throw new StoreError('Cannot demote the last Trip Admin', 400, 'LAST_ADMIN');
        }
      }
      member.role = patch.role;
    }

    if (patch.leftAt !== undefined) {
      member.leftAt = patch.leftAt;
      member.isActive = patch.leftAt === null;
    }

    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

  setTripStatus(tripId: string, status: TripStatus): TripBundle {
    const bundle = this.getById(tripId);
    bundle.trip.status = status;
    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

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
  ): TripBundle {
    const bundle = this.getById(tripId);
    if (bundle.trip.routeVersion !== payload.expectedVersion) {
      throw new StoreError(
        'Route was updated by a teammate — refreshed to latest order',
        409,
        'CONFLICT_ROUTE_VERSION'
      );
    }
    const cleanName = payload.name.trim();
    if (!cleanName) {
      throw new StoreError('Stop name is required');
    }

    const fallbackCoords =
      payload.lat === null || payload.lng === null ? lookupCityCoords(cleanName) : null;

    const result = insertStopBetween(
      tripId,
      bundle.stops,
      bundle.legs,
      payload.insertAfterIndex,
      {
        id: `stop_${crypto.randomUUID()}`,
        tripId,
        name: cleanName,
        arrivalAt: payload.arrivalAt,
        departureAt: payload.departureAt,
        durationText: payload.durationText?.trim() ?? '',
        notes: payload.notes?.trim() ?? '',
        lat: payload.lat ?? fallbackCoords?.lat ?? null,
        lng: payload.lng ?? fallbackCoords?.lng ?? null,
      },
      payload.modeBefore || 'car',
      payload.modeAfter || 'car'
    );

    bundle.stops = result.stops;
    bundle.legs = result.legs;
    bundle.trip.origin = result.stops[0]?.name ?? bundle.trip.origin;
    bundle.trip.destination =
      result.stops[result.stops.length - 1]?.name ?? bundle.trip.destination;
    bundle.trip.routeVersion += 1;

    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

  reorderStopsAtomic(
    tripId: string,
    expectedVersion: number,
    orderedStopIds: string[]
  ): TripBundle {
    const bundle = this.getById(tripId);
    if (bundle.trip.routeVersion !== expectedVersion) {
      throw new StoreError(
        'Route was updated by a teammate — refreshed to latest order',
        409,
        'CONFLICT_ROUTE_VERSION'
      );
    }

    const result = reorderStopsPure(tripId, bundle.stops, bundle.legs, orderedStopIds);
    bundle.stops = result.stops;
    bundle.legs = result.legs;
    bundle.trip.origin = result.stops[0]?.name ?? bundle.trip.origin;
    bundle.trip.destination =
      result.stops[result.stops.length - 1]?.name ?? bundle.trip.destination;
    bundle.trip.routeVersion += 1;

    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

  deleteStopAtomic(tripId: string, expectedVersion: number, stopId: string): TripBundle {
    const bundle = this.getById(tripId);
    if (bundle.trip.routeVersion !== expectedVersion) {
      throw new StoreError(
        'Route was updated by a teammate — refreshed to latest order',
        409,
        'CONFLICT_ROUTE_VERSION'
      );
    }

    try {
      const result = deleteStopPure(tripId, bundle.stops, bundle.legs, stopId);
      bundle.stops = result.stops;
      bundle.legs = result.legs;
      bundle.trip.origin = result.stops[0]?.name ?? bundle.trip.origin;
      bundle.trip.destination =
        result.stops[result.stops.length - 1]?.name ?? bundle.trip.destination;
      bundle.trip.routeVersion += 1;
      this.saveToDisk();
      return this.cloneBundle(bundle);
    } catch (err) {
      throw new StoreError(err instanceof Error ? err.message : 'Unable to delete stop', 400);
    }
  }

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
  ): TripBundle {
    const bundle = this.getById(tripId);
    const stop = bundle.stops.find((s) => s.id === stopId);
    if (!stop) {
      throw new StoreError('Stop not found', 404, 'STOP_NOT_FOUND');
    }

    if (patch.name !== undefined) {
      const clean = patch.name.trim();
      if (!clean) throw new StoreError('Stop name cannot be empty');
      stop.name = clean;
      if (patch.lat === undefined && patch.lng === undefined) {
        const coords = lookupCityCoords(clean);
        if (coords.lat !== null && coords.lng !== null) {
          stop.lat = coords.lat;
          stop.lng = coords.lng;
        }
      }
    }
    if (patch.arrivalAt !== undefined) stop.arrivalAt = patch.arrivalAt;
    if (patch.departureAt !== undefined) stop.departureAt = patch.departureAt;
    if (patch.durationText !== undefined) stop.durationText = patch.durationText.trim();
    if (patch.notes !== undefined) stop.notes = patch.notes.trim();
    if (patch.lat !== undefined) stop.lat = patch.lat;
    if (patch.lng !== undefined) stop.lng = patch.lng;

    const ordered = normalizeStops(bundle.stops);
    bundle.trip.origin = ordered[0]?.name ?? bundle.trip.origin;
    bundle.trip.destination = ordered[ordered.length - 1]?.name ?? bundle.trip.destination;

    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

  updateLegMode(tripId: string, legId: string, travelMode: TravelMode): TripBundle {
    const bundle = this.getById(tripId);
    const leg = bundle.legs.find((l) => l.id === legId);
    if (!leg) {
      throw new StoreError('Route leg not found', 404, 'LEG_NOT_FOUND');
    }
    leg.travelMode = travelMode;
    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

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
  ): TripBundle {
    const bundle = this.getById(tripId);
    const title = payload.title.trim();
    if (!title) {
      throw new StoreError('Expense title is required');
    }
    if (!Number.isInteger(payload.amountMinor) || payload.amountMinor <= 0) {
      throw new StoreError('Expense amount must be greater than zero');
    }
    if (!bundle.members.some((m) => m.id === payload.paidByMemberId)) {
      throw new StoreError('Selected payer is not a member of this trip');
    }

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

    const expenseId = payload.expenseId || `exp_${crypto.randomUUID()}`;
    const normalizedDate = normalizeExpenseDateIso(payload.expenseDate);
    const expense: Expense = {
      id: expenseId,
      tripId,
      title,
      amountMinor: payload.amountMinor,
      category: payload.category,
      expenseDate: normalizedDate,
      paidByMemberId: payload.paidByMemberId,
      splitType: payload.splitType,
      isFixedUpfront: Boolean(payload.isFixedUpfront),
      createdByMemberId: payload.createdByMemberId,
      updatedAt: new Date().toISOString(),
      splits: payload.splits.map((s) => ({
        id: `sp_${expenseId}_${s.memberId}`,
        expenseId,
        memberId: s.memberId,
        shareMinor: s.shareMinor,
        isAdminOverride: Boolean(s.isAdminOverride),
      })),
    };

    const existingIndex = bundle.expenses.findIndex((e) => e.id === expenseId);
    if (existingIndex >= 0) {
      bundle.expenses[existingIndex] = expense;
    } else {
      bundle.expenses.unshift(expense);
    }

    this.saveToDisk();
    return this.cloneBundle(bundle);
  }

  deleteExpense(tripId: string, expenseId: string): TripBundle {
    const bundle = this.getById(tripId);
    bundle.expenses = bundle.expenses.filter((e) => e.id !== expenseId);
    this.saveToDisk();
    return this.cloneBundle(bundle);
  }
}

export const tripStore = new TripStore();
