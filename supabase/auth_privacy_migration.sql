-- TripSplit Accounts, Private Trips & Revocable Invites Migration
-- Safe, idempotent migration to run in Supabase SQL Editor on top of supabase/schema.sql.

-- 1. User Profiles linked to Supabase Auth
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Trip Privacy & Revocable Invite Columns
ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS owner_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'guest' CHECK (visibility IN ('private', 'guest')),
  ADD COLUMN IF NOT EXISTS invite_token text NULL,
  ADD COLUMN IF NOT EXISTS invite_enabled boolean NOT NULL DEFAULT true;

-- 3. Member Account Ownership Columns
ALTER TABLE members
  ADD COLUMN IF NOT EXISTS user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_guest boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS idx_trips_owner_user_id ON trips(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_members_user_id ON members(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_members_trip_user_unique
  ON members(trip_id, user_id)
  WHERE user_id IS NOT NULL;

-- 4. Row-Level Security (RLS) for User Profiles
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'profiles_select_own'
  ) THEN
    CREATE POLICY profiles_select_own ON profiles
      FOR SELECT USING (auth.uid() = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'profiles' AND policyname = 'profiles_upsert_own'
  ) THEN
    CREATE POLICY profiles_upsert_own ON profiles
      FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
  END IF;
END $$;
