-- TripSplit PostgreSQL / Supabase Schema + Atomic RPCs + Realtime
-- Idempotent script aligned with BASE.md Sections 5 & 7.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Core Tables
CREATE TABLE IF NOT EXISTS trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  join_code text UNIQUE NOT NULL,
  name text NOT NULL,
  origin text NOT NULL,
  destination text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  base_currency text NOT NULL CHECK (base_currency IN ('INR', 'USD', 'EUR', 'GBP')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  route_version integer NOT NULL DEFAULT 1,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz NULL,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  order_index integer NOT NULL CHECK (order_index >= 0),
  name text NOT NULL,
  stop_type text NOT NULL CHECK (stop_type IN ('origin', 'intermediate', 'destination')),
  arrival_at timestamptz NULL,
  departure_at timestamptz NULL,
  duration_text text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  lat double precision NULL,
  lng double precision NULL,
  CONSTRAINT stops_trip_order_unique UNIQUE (trip_id, order_index) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE IF NOT EXISTS route_legs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_stop_id uuid NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  to_stop_id uuid NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  travel_mode text NOT NULL DEFAULT 'car' CHECK (travel_mode IN ('car', 'bus', 'train', 'flight', 'bike', 'walk')),
  CONSTRAINT route_legs_unique_pair UNIQUE (trip_id, from_stop_id, to_stop_id)
);

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  category text NOT NULL CHECK (category IN ('stay', 'food', 'transport', 'activities', 'shopping', 'other')),
  expense_date timestamptz NOT NULL,
  paid_by_member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  split_type text NOT NULL CHECK (split_type IN ('equal', 'exact')),
  is_fixed_upfront boolean NOT NULL DEFAULT false,
  created_by_member_id uuid NULL REFERENCES members(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expense_splits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  share_minor bigint NOT NULL CHECK (share_minor >= 0),
  is_admin_override boolean NOT NULL DEFAULT false,
  CONSTRAINT expense_splits_unique_member UNIQUE (expense_id, member_id)
);

-- 2. Indexes
CREATE INDEX IF NOT EXISTS idx_trips_join_code ON trips(join_code);
CREATE INDEX IF NOT EXISTS idx_members_trip_id ON members(trip_id);
CREATE INDEX IF NOT EXISTS idx_stops_trip_order ON stops(trip_id, order_index);
CREATE INDEX IF NOT EXISTS idx_route_legs_trip_id ON route_legs(trip_id);
CREATE INDEX IF NOT EXISTS idx_expenses_trip_date ON expenses(trip_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS idx_expense_splits_expense_id ON expense_splits(expense_id);

-- 3. Atomic Concurrency RPCs
CREATE OR REPLACE FUNCTION insert_stop_atomic(
  p_trip_id uuid,
  p_expected_version int,
  p_insert_index int,
  p_name text,
  p_arrival_at timestamptz,
  p_departure_at timestamptz,
  p_duration_text text,
  p_notes text,
  p_mode_before text,
  p_mode_after text,
  p_lat double precision,
  p_lng double precision
) RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_version int;
  v_new_stop_id uuid;
  v_total int;
  v_prev_stop_id uuid;
  v_next_stop_id uuid;
BEGIN
  SELECT route_version INTO v_current_version FROM trips WHERE id = p_trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRIP_NOT_FOUND';
  END IF;
  IF v_current_version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_ROUTE_VERSION';
  END IF;

  SET CONSTRAINTS stops_trip_order_unique DEFERRED;

  UPDATE stops
    SET order_index = order_index + 1
  WHERE trip_id = p_trip_id AND order_index >= p_insert_index;

  INSERT INTO stops (trip_id, order_index, name, stop_type, arrival_at, departure_at, duration_text, notes, lat, lng)
  VALUES (p_trip_id, p_insert_index, p_name, 'intermediate', p_arrival_at, p_departure_at, COALESCE(p_duration_text, ''), COALESCE(p_notes, ''), p_lat, p_lng)
  RETURNING id INTO v_new_stop_id;

  SELECT count(*) INTO v_total FROM stops WHERE trip_id = p_trip_id;
  UPDATE stops
    SET stop_type = CASE
      WHEN order_index = 0 THEN 'origin'
      WHEN order_index = v_total - 1 THEN 'destination'
      ELSE 'intermediate'
    END
  WHERE trip_id = p_trip_id;

  SELECT id INTO v_prev_stop_id FROM stops WHERE trip_id = p_trip_id AND order_index = p_insert_index - 1;
  SELECT id INTO v_next_stop_id FROM stops WHERE trip_id = p_trip_id AND order_index = p_insert_index + 1;

  IF v_prev_stop_id IS NOT NULL AND v_next_stop_id IS NOT NULL THEN
    DELETE FROM route_legs WHERE trip_id = p_trip_id AND from_stop_id = v_prev_stop_id AND to_stop_id = v_next_stop_id;
  END IF;
  IF v_prev_stop_id IS NOT NULL THEN
    INSERT INTO route_legs (trip_id, from_stop_id, to_stop_id, travel_mode)
    VALUES (p_trip_id, v_prev_stop_id, v_new_stop_id, COALESCE(p_mode_before, 'car'))
    ON CONFLICT (trip_id, from_stop_id, to_stop_id) DO UPDATE SET travel_mode = EXCLUDED.travel_mode;
  END IF;
  IF v_next_stop_id IS NOT NULL THEN
    INSERT INTO route_legs (trip_id, from_stop_id, to_stop_id, travel_mode)
    VALUES (p_trip_id, v_new_stop_id, v_next_stop_id, COALESCE(p_mode_after, 'car'))
    ON CONFLICT (trip_id, from_stop_id, to_stop_id) DO UPDATE SET travel_mode = EXCLUDED.travel_mode;
  END IF;

  UPDATE trips SET route_version = route_version + 1 WHERE id = p_trip_id RETURNING route_version INTO v_current_version;
  RETURN v_current_version;
END;
$$;

CREATE OR REPLACE FUNCTION reorder_stops_atomic(
  p_trip_id uuid,
  p_expected_version int,
  p_ordered_stop_ids uuid[]
) RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_version int;
  v_total int;
  v_idx int;
  v_from uuid;
  v_to uuid;
  v_mode text;
  v_existing_legs jsonb;
BEGIN
  SELECT route_version INTO v_current_version FROM trips WHERE id = p_trip_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TRIP_NOT_FOUND';
  END IF;
  IF v_current_version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_ROUTE_VERSION';
  END IF;

  SET CONSTRAINTS stops_trip_order_unique DEFERRED;
  v_total := array_length(p_ordered_stop_ids, 1);

  FOR v_idx IN 1..v_total LOOP
    UPDATE stops
      SET order_index = v_idx - 1,
          stop_type = CASE
            WHEN v_idx = 1 THEN 'origin'
            WHEN v_idx = v_total THEN 'destination'
            ELSE 'intermediate'
          END
    WHERE id = p_ordered_stop_ids[v_idx] AND trip_id = p_trip_id;
  END LOOP;

  SELECT COALESCE(
    jsonb_object_agg(from_stop_id::text || ':' || to_stop_id::text, travel_mode),
    '{}'::jsonb
  ) INTO v_existing_legs
  FROM route_legs
  WHERE trip_id = p_trip_id;

  DELETE FROM route_legs WHERE trip_id = p_trip_id;

  FOR v_idx IN 1..(v_total - 1) LOOP
    v_from := p_ordered_stop_ids[v_idx];
    v_to := p_ordered_stop_ids[v_idx + 1];
    v_mode := v_existing_legs ->> (v_from::text || ':' || v_to::text);
    INSERT INTO route_legs (trip_id, from_stop_id, to_stop_id, travel_mode)
    VALUES (p_trip_id, v_from, v_to, COALESCE(v_mode, 'car'));
  END LOOP;

  UPDATE trips SET route_version = route_version + 1 WHERE id = p_trip_id RETURNING route_version INTO v_current_version;
  RETURN v_current_version;
END;
$$;

CREATE OR REPLACE FUNCTION delete_stop_atomic(
  p_trip_id uuid,
  p_expected_version int,
  p_stop_id uuid
) RETURNS int
LANGUAGE plpgsql
AS $$
DECLARE
  v_current_version int;
  v_order int;
  v_total int;
  v_prev_id uuid;
  v_next_id uuid;
  v_prev_mode text;
BEGIN
  SELECT route_version INTO v_current_version FROM trips WHERE id = p_trip_id FOR UPDATE;
  IF v_current_version <> p_expected_version THEN
    RAISE EXCEPTION 'CONFLICT_ROUTE_VERSION';
  END IF;

  SELECT count(*) INTO v_total FROM stops WHERE trip_id = p_trip_id;
  IF v_total <= 2 THEN
    RAISE EXCEPTION 'MIN_TWO_STOPS_REQUIRED';
  END IF;

  SELECT order_index INTO v_order FROM stops WHERE id = p_stop_id AND trip_id = p_trip_id;
  SELECT id INTO v_prev_id FROM stops WHERE trip_id = p_trip_id AND order_index = v_order - 1;
  SELECT id INTO v_next_id FROM stops WHERE trip_id = p_trip_id AND order_index = v_order + 1;
  SELECT travel_mode INTO v_prev_mode FROM route_legs WHERE trip_id = p_trip_id AND from_stop_id = v_prev_id AND to_stop_id = p_stop_id;

  SET CONSTRAINTS stops_trip_order_unique DEFERRED;
  DELETE FROM stops WHERE id = p_stop_id AND trip_id = p_trip_id;

  UPDATE stops SET order_index = order_index - 1 WHERE trip_id = p_trip_id AND order_index > v_order;
  SELECT count(*) INTO v_total FROM stops WHERE trip_id = p_trip_id;
  UPDATE stops
    SET stop_type = CASE
      WHEN order_index = 0 THEN 'origin'
      WHEN order_index = v_total - 1 THEN 'destination'
      ELSE 'intermediate'
    END
  WHERE trip_id = p_trip_id;

  IF v_prev_id IS NOT NULL AND v_next_id IS NOT NULL THEN
    INSERT INTO route_legs (trip_id, from_stop_id, to_stop_id, travel_mode)
    VALUES (p_trip_id, v_prev_id, v_next_id, COALESCE(v_prev_mode, 'car'))
    ON CONFLICT (trip_id, from_stop_id, to_stop_id) DO NOTHING;
  END IF;

  UPDATE trips SET route_version = route_version + 1 WHERE id = p_trip_id RETURNING route_version INTO v_current_version;
  RETURN v_current_version;
END;
$$;

CREATE OR REPLACE FUNCTION upsert_expense_atomic(
  p_expense_id uuid,
  p_trip_id uuid,
  p_title text,
  p_amount_minor bigint,
  p_category text,
  p_expense_date timestamptz,
  p_paid_by_member_id uuid,
  p_split_type text,
  p_is_fixed_upfront boolean,
  p_created_by_member_id uuid,
  p_splits jsonb
) RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_expense_id uuid;
  v_sum bigint;
BEGIN
  SELECT COALESCE(SUM((elem->>'shareMinor')::bigint), 0)
    INTO v_sum
  FROM jsonb_array_elements(p_splits) AS elem;

  IF v_sum <> p_amount_minor THEN
    RAISE EXCEPTION 'SPLIT_SUM_MISMATCH: expected %, got %', p_amount_minor, v_sum;
  END IF;

  IF p_expense_id IS NULL THEN
    INSERT INTO expenses (trip_id, title, amount_minor, category, expense_date, paid_by_member_id, split_type, is_fixed_upfront, created_by_member_id)
    VALUES (p_trip_id, p_title, p_amount_minor, p_category, p_expense_date, p_paid_by_member_id, p_split_type, p_is_fixed_upfront, p_created_by_member_id)
    RETURNING id INTO v_expense_id;
  ELSE
    UPDATE expenses
      SET title = p_title,
          amount_minor = p_amount_minor,
          category = p_category,
          expense_date = p_expense_date,
          paid_by_member_id = p_paid_by_member_id,
          split_type = p_split_type,
          is_fixed_upfront = p_is_fixed_upfront,
          updated_at = now()
    WHERE id = p_expense_id AND trip_id = p_trip_id
    RETURNING id INTO v_expense_id;
    DELETE FROM expense_splits WHERE expense_id = v_expense_id;
  END IF;

  INSERT INTO expense_splits (expense_id, member_id, share_minor, is_admin_override)
  SELECT v_expense_id, (elem->>'memberId')::uuid, (elem->>'shareMinor')::bigint, COALESCE((elem->>'isAdminOverride')::boolean, false)
  FROM jsonb_array_elements(p_splits) AS elem;

  RETURN v_expense_id;
END;
$$;

-- 4. RLS & Collaborative Access Policies
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE route_legs ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['trips','members','stops','route_legs','expenses','expense_splits'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON %I', tbl, tbl);
    EXECUTE format('CREATE POLICY "allow_all_%s" ON %I FOR ALL USING (true) WITH CHECK (true)', tbl, tbl);
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.trips,
  public.members,
  public.stops,
  public.route_legs,
  public.expenses,
  public.expense_splits
TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION insert_stop_atomic TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION reorder_stops_atomic TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION delete_stop_atomic TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION upsert_expense_atomic TO anon, authenticated, service_role;

-- 5. Enable Supabase Realtime Publication on all 6 tables (idempotent)
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY['trips','members','stops','route_legs','expenses','expense_splits'] LOOP
      IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
      END IF;
    END LOOP;
  END IF;
END $$;

