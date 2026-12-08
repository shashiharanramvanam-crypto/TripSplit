import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { TripBundle, TripVisibility } from '../types/trip.ts';

interface TripPrivacyRecord {
  visibility: TripVisibility;
  ownerUserId: string | null;
  inviteToken: string | null;
  inviteEnabled: boolean;
}

interface MemberOwnershipRecord {
  tripId: string;
  userId: string | null;
  isGuest: boolean;
}

interface PrivacyStoreData {
  trips: Record<string, TripPrivacyRecord>;
  members: Record<string, MemberOwnershipRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'auth-privacy.json');

export function generateInviteToken(): string {
  return `inv_${crypto.randomBytes(16).toString('base64url')}`;
}

class PrivacyMetaStore {
  private state: PrivacyStoreData;

  constructor() {
    this.state = this.load();
  }

  private load(): PrivacyStoreData {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) as Partial<PrivacyStoreData>;
        return {
          trips: parsed.trips ?? {},
          members: parsed.members ?? {},
        };
      }
    } catch {
      // Ignore corrupt sidecar and start clean
    }
    return { trips: {}, members: {} };
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  setTripMeta(tripId: string, meta: TripPrivacyRecord): TripPrivacyRecord {
    this.state.trips[tripId] = meta;
    this.persist();
    return meta;
  }

  getTripMeta(tripId: string): TripPrivacyRecord | null {
    return this.state.trips[tripId] ?? null;
  }

  setMemberMeta(memberId: string, meta: MemberOwnershipRecord): void {
    this.state.members[memberId] = meta;
    this.persist();
  }

  getMemberMeta(memberId: string): MemberOwnershipRecord | null {
    return this.state.members[memberId] ?? null;
  }

  rotateInviteToken(tripId: string): string {
    const existing = this.state.trips[tripId] ?? {
      visibility: 'private' as TripVisibility,
      ownerUserId: null,
      inviteToken: null,
      inviteEnabled: true,
    };
    const nextToken = generateInviteToken();
    this.state.trips[tripId] = {
      ...existing,
      inviteToken: nextToken,
      inviteEnabled: true,
    };
    this.persist();
    return nextToken;
  }

  setInviteEnabled(tripId: string, enabled: boolean): TripPrivacyRecord {
    const existing = this.state.trips[tripId] ?? {
      visibility: 'private' as TripVisibility,
      ownerUserId: null,
      inviteToken: generateInviteToken(),
      inviteEnabled: enabled,
    };
    this.state.trips[tripId] = {
      ...existing,
      inviteToken: existing.inviteToken || generateInviteToken(),
      inviteEnabled: enabled,
    };
    this.persist();
    return this.state.trips[tripId];
  }

  listTripIdsForUser(userId: string): string[] {
    const ids = new Set<string>();
    for (const [tripId, meta] of Object.entries(this.state.trips)) {
      if (meta.ownerUserId === userId) ids.add(tripId);
    }
    for (const meta of Object.values(this.state.members)) {
      if (meta.userId === userId) ids.add(meta.tripId);
    }
    return Array.from(ids);
  }

  applyToBundle(bundle: TripBundle): TripBundle {
    const tripMeta = this.state.trips[bundle.trip.id];
    const visibility: TripVisibility = bundle.trip.isDemo
      ? 'guest'
      : tripMeta?.visibility ?? bundle.trip.visibility ?? 'guest';

    const trip = {
      ...bundle.trip,
      visibility,
      ownerUserId: tripMeta?.ownerUserId ?? bundle.trip.ownerUserId ?? null,
      inviteToken: tripMeta?.inviteToken ?? bundle.trip.inviteToken ?? null,
      inviteEnabled:
        typeof tripMeta?.inviteEnabled === 'boolean'
          ? tripMeta.inviteEnabled
          : bundle.trip.inviteEnabled ?? true,
    };

    const members = bundle.members.map((m) => {
      const mMeta = this.state.members[m.id];
      const userId = mMeta?.userId ?? m.userId ?? null;
      const isGuest =
        typeof mMeta?.isGuest === 'boolean'
          ? mMeta.isGuest
          : typeof m.isGuest === 'boolean'
            ? m.isGuest
            : !userId;
      return {
        ...m,
        userId,
        isGuest,
      };
    });

    return {
      ...bundle,
      trip,
      members,
    };
  }
}

export const privacyMetaStore = new PrivacyMetaStore();
