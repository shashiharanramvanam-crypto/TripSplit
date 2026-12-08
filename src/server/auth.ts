import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser } from '../types/trip.ts';
import type { GuestTripSession } from '../lib/auth/access.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LOCAL_USERS_FILE = path.join(DATA_DIR, 'auth-users.json');

// Session signing key from env or ephemeral per-process 256-bit fallback (never hardcoded)
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface LocalUserRecord {
  id: string;
  email: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface VerifiedTokenCacheEntry {
  user: AuthUser;
  expiresAt: number;
}

const tokenCache = new Map<string, VerifiedTokenCacheEntry>();

function getSupabaseAuthClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();
  if (!url || !key || url.includes('your-project-id') || key.includes('your-supabase-anon-key')) {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function hmacSign(payloadB64: string): string {
  return crypto
    .createHmac('sha256', SESSION_SIGNING_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

function timingSafeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signPayload(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = hmacSign(encoded);
  return `${encoded}.${sig}`;
}

function verifySignedPayload<T>(token: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = hmacSign(encoded);
  if (!timingSafeCompare(sig, expected)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

export function signGuestToken(tripId: string, memberId: string): string {
  return signPayload({
    typ: 'guest',
    tripId,
    memberId,
    iat: Date.now(),
  });
}

export function verifyGuestToken(token: string | null | undefined): GuestTripSession | null {
  if (!token || typeof token !== 'string') return null;
  const payload = verifySignedPayload<{ typ?: string; tripId?: string; memberId?: string }>(
    token.trim()
  );
  if (!payload || payload.typ !== 'guest' || !payload.tripId || !payload.memberId) {
    return null;
  }
  return { tripId: payload.tripId, memberId: payload.memberId };
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function loadLocalUsers(): LocalUserRecord[] {
  try {
    if (fs.existsSync(LOCAL_USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_USERS_FILE, 'utf8'));
      if (Array.isArray(parsed)) return parsed as LocalUserRecord[];
    }
  } catch {
    // ignore corrupt local users file
  }
  return [];
}

function saveLocalUsers(users: LocalUserRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${LOCAL_USERS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), 'utf8');
  fs.renameSync(tmp, LOCAL_USERS_FILE);
}

function signLocalSessionToken(user: AuthUser): string {
  return signPayload({
    typ: 'local_user',
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
    this.name = 'AuthError';
  }
}

function validateEmail(email: string): string {
  const clean = email.trim().toLowerCase();
  if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new AuthError('Please enter a valid email address.', 400);
  }
  return clean;
}

function validatePassword(password: string): string {
  if (typeof password !== 'string' || password.length < 6) {
    throw new AuthError('Password must be at least 6 characters long.', 400);
  }
  if (password.length > 128) {
    throw new AuthError('Password is too long.', 400);
  }
  return password;
}

export interface AuthResult {
  status: 'signed_in' | 'confirm_email';
  accessToken?: string;
  user?: AuthUser;
  message?: string;
}

function getSupabaseAdminClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey || url.includes('your-project-id')) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function signUpWithEmail(
  rawEmail: string,
  rawPassword: string,
  rawDisplayName: string
): Promise<AuthResult> {
  const email = validateEmail(rawEmail);
  const password = validatePassword(rawPassword);
  const displayName = rawDisplayName.trim() || email.split('@')[0] || 'Traveler';

  const supa = getSupabaseAuthClient();
  const adminSupa = getSupabaseAdminClient();

  if (supa) {
    // When service role key is configured on the server, create & confirm user directly
    // so signups work reliably without hitting Supabase's 2-emails/hour built-in SMTP limit.
    if (adminSupa) {
      const { data: created, error: createErr } = await adminSupa.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName },
      });

      if (createErr) {
        const lower = (createErr.message || '').toLowerCase();
        if (lower.includes('already') || lower.includes('registered') || lower.includes('exists')) {
          throw new AuthError(
            'An account with this email already exists. Please sign in instead.',
            409
          );
        }
        throw new AuthError(createErr.message || 'Unable to create account.', 400);
      }

      if (created.user) {
        try {
          await adminSupa.from('profiles').upsert({
            id: created.user.id,
            email,
            display_name: displayName,
          });
        } catch {
          // Non-blocking if profiles table migration not run yet
        }

        const { data: signInData, error: signInErr } = await supa.auth.signInWithPassword({
          email,
          password,
        });
        if (!signInErr && signInData.user && signInData.session?.access_token) {
          return {
            status: 'signed_in',
            accessToken: signInData.session.access_token,
            user: {
              id: signInData.user.id,
              email: signInData.user.email || email,
              displayName,
              provider: 'supabase',
            },
          };
        }
      }
    }

    const { data, error } = await supa.auth.signUp({
      email,
      password,
      options: {
        data: { display_name: displayName },
      },
    });

    if (error) {
      const lower = (error.message || '').toLowerCase();
      if (lower.includes('rate limit') || error.status === 429) {
        throw new AuthError(
          "Supabase's built-in email limit (2 confirmation emails/hour) was reached. In Supabase Dashboard → Authentication → Providers → Email, turn OFF 'Confirm email' and click Save for instant signups without email limits.",
          429
        );
      }
      if (lower.includes('already') || lower.includes('registered')) {
        throw new AuthError(
          'An account with this email already exists. Please sign in instead.',
          409
        );
      }
      throw new AuthError(error.message || 'Unable to create account.', 400);
    }

    if (data.user && data.session?.access_token) {
      // Best-effort profile upsert using the new user's JWT so RLS (auth.uid() = id) succeeds
      try {
        const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
        const key = (
          process.env.SUPABASE_ANON_KEY ||
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
          ''
        ).trim();
        if (url && key) {
          const userClient = createClient(url, key, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
          });
          await userClient.from('profiles').upsert({
            id: data.user.id,
            email,
            display_name: displayName,
          });
        }
      } catch {
        // Non-blocking if migration hasn't run yet
      }

      const user: AuthUser = {
        id: data.user.id,
        email: data.user.email || email,
        displayName,
        provider: 'supabase',
      };
      return {
        status: 'signed_in',
        accessToken: data.session.access_token,
        user,
      };
    }

    if (data.user && !data.session) {
      return {
        status: 'confirm_email',
        message:
          'Account created! Check your inbox to confirm your email address, then sign in with your password.',
      };
    }

    throw new AuthError('Unable to complete signup. Please try again.', 400);
  }

  // Local fallback auth (scrypt + random salt) when Supabase is not configured
  const users = loadLocalUsers();
  if (users.some((u) => u.email === email)) {
    throw new AuthError('An account with this email already exists. Please sign in instead.', 409);
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const record: LocalUserRecord = {
    id: crypto.randomUUID(),
    email,
    displayName,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  users.push(record);
  saveLocalUsers(users);

  const user: AuthUser = {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    provider: 'local',
  };
  return {
    status: 'signed_in',
    accessToken: signLocalSessionToken(user),
    user,
  };
}

export async function signInWithEmail(
  rawEmail: string,
  rawPassword: string
): Promise<AuthResult> {
  const email = validateEmail(rawEmail);
  const password = validatePassword(rawPassword);

  const supa = getSupabaseAuthClient();
  if (supa) {
    const { data, error } = await supa.auth.signInWithPassword({ email, password });
    if (error || !data.user || !data.session?.access_token) {
      throw new AuthError(error?.message || 'Invalid email or password.', 401);
    }

    const displayName =
      String(data.user.user_metadata?.display_name ?? '').trim() ||
      data.user.email?.split('@')[0] ||
      'Traveler';

    const user: AuthUser = {
      id: data.user.id,
      email: data.user.email || email,
      displayName,
      provider: 'supabase',
    };

    return {
      status: 'signed_in',
      accessToken: data.session.access_token,
      user,
    };
  }

  // Local fallback auth
  const users = loadLocalUsers();
  const record = users.find((u) => u.email === email);
  if (!record) {
    throw new AuthError('Invalid email or password.', 401);
  }
  const computedHash = hashPassword(password, record.salt);
  if (!timingSafeCompare(computedHash, record.passwordHash)) {
    throw new AuthError('Invalid email or password.', 401);
  }

  const user: AuthUser = {
    id: record.id,
    email: record.email,
    displayName: record.displayName,
    provider: 'local',
  };

  return {
    status: 'signed_in',
    accessToken: signLocalSessionToken(user),
    user,
  };
}

export async function verifyBearerToken(token: string | null | undefined): Promise<AuthUser | null> {
  if (!token || typeof token !== 'string') return null;
  const clean = token.trim();
  if (!clean) return null;

  // 1. Check local signed session token first (works in local mode)
  const localPayload = verifySignedPayload<{
    typ?: string;
    id?: string;
    email?: string;
    displayName?: string;
    exp?: number;
  }>(clean);
  if (
    localPayload &&
    localPayload.typ === 'local_user' &&
    localPayload.id &&
    localPayload.email &&
    typeof localPayload.exp === 'number' &&
    localPayload.exp > Date.now()
  ) {
    return {
      id: localPayload.id,
      email: localPayload.email,
      displayName: localPayload.displayName || 'Traveler',
      provider: 'local',
    };
  }

  // 2. Verify Supabase JWT via Supabase Auth API (short 60s cache by token hash)
  const supa = getSupabaseAuthClient();
  if (!supa) return null;

  const cacheKey = crypto.createHash('sha256').update(clean).digest('hex');
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user;
  }

  try {
    const { data, error } = await supa.auth.getUser(clean);
    if (error || !data.user) {
      tokenCache.delete(cacheKey);
      return null;
    }
    const displayName =
      String(data.user.user_metadata?.display_name ?? '').trim() ||
      data.user.email?.split('@')[0] ||
      'Traveler';
    const user: AuthUser = {
      id: data.user.id,
      email: data.user.email || '',
      displayName,
      provider: 'supabase',
    };
    tokenCache.set(cacheKey, { user, expiresAt: Date.now() + 60_000 });
    return user;
  } catch {
    return null;
  }
}

export function extractBearerFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match ? match[1].trim() : null;
}
