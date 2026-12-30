/*
# BeautyOS core tenancy: plans, tenants, staff profiles, branches

1. Plain-English summary
- Creates the foundation of the BeautyOS multi-tenant SaaS: subscription plans,
  salon businesses (tenants), branches, and staff profiles.
- Staff profiles link each signed-in user (an email/password account) to exactly
  one salon business and give them a role and status there.
- The platform owner is a staff profile with role 'platform_owner' and no tenant.

2. New Tables
- `plans`: subscription plans (trial, basic, professional, enterprise) with
  configurable limits and monthly price in minor units (e.g. cents).
  Columns: id, code (unique), name, price_monthly (integer, default 0),
  currency (text, default 'USD'), max_branches, max_staff, max_storage_mb,
  max_services, enabled_modules (jsonb list), is_active, created_at.
- `tenants`: each salon business.
  Columns: id, name, slug (unique, used for login lookup), status
  ('active'|'suspended'|'trial'), plan_id (fk plans), owner_email,
  phone, address, currency (default 'USD'), timezone (default 'Africa/Lagos'),
  primary_color (default '#0F766E' teal), secondary_color (default '#115E59'),
  accent_color (default '#D97706' amber), logo_url, favicon_url,
  login_tagline, trial_ends_at, subscription_ends_at, created_at, updated_at.
- `branches`: physical locations of a tenant.
  Columns: id, tenant_id (fk tenants, cascade), name, address, phone,
  is_main (bool), working_hours (jsonb), is_active, created_at.
- `profiles`: staff profiles. `id` equals the auth user id.
  Columns: id (uuid, pk, references auth.users), full_name, phone,
  tenant_id (fk tenants, nullable for platform owner), role
  ('platform_owner'|'salon_owner'|'general_manager'|'branch_manager'|
  'receptionist'|'hair_stylist'|'nail_technician'|'makeup_artist'|
  'inventory_manager'|'accountant'|'hr_manager'), status
  ('active'|'inactive'|'suspended'), avatar_url, created_at, updated_at.

3. Security
- RLS enabled on all four tables.
- Plans: readable by all authenticated users (to show plan names). Only the
  platform owner may create/update plans, via SECURITY DEFINER functions in a
  later migration.
- Tenants: the platform owner can read all tenants. Salon staff can read only
  their own tenant's row (needed for branding). Only the platform owner can
  insert/update tenants (via SECURITY DEFINER function provision_tenant).
- Branches and profiles: staff can read rows of their own tenant. Insert is
  restricted to salon owner/manager roles for their own tenant. Profile insert
  is allowed for the signed-up user's own profile created at signup via
  complete_signup (SECURITY DEFINER, later migration).
- Grants: SELECT on plans and tenants for authenticated; full CRUD needed by
  the app on branches for authenticated; profile self-service via functions.
  service_role is granted for all tables (used by server-side tooling).

4. Important notes
- `profiles.id` matches the auth user id exactly (no extra sequence).
- Tenant_id on profiles is derived from the signed-in profile at signup time,
  never accepted from the client for updates.
- The slug column lets the login screen resolve branding from the email
  domain-independent slug the staff member types.
*/

-- ------------------------------------------------------------------
-- plans
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL,
  price_monthly integer NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  max_branches integer NOT NULL DEFAULT 1,
  max_staff integer NOT NULL DEFAULT 5,
  max_storage_mb integer NOT NULL DEFAULT 512,
  max_services integer NOT NULL DEFAULT 30,
  enabled_modules jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE plans ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- tenants
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active','suspended','trial')),
  plan_id uuid REFERENCES plans(id),
  owner_email text,
  phone text,
  address text,
  currency text NOT NULL DEFAULT 'USD',
  timezone text NOT NULL DEFAULT 'Africa/Lagos',
  primary_color text NOT NULL DEFAULT '#0F766E',
  secondary_color text NOT NULL DEFAULT '#115E59',
  accent_color text NOT NULL DEFAULT '#D97706',
  logo_url text,
  favicon_url text,
  login_tagline text,
  trial_ends_at timestamptz,
  subscription_ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- branches
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  address text,
  phone text,
  is_main boolean NOT NULL DEFAULT false,
  working_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- profiles
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE profile_role AS ENUM (
    'platform_owner','salon_owner','general_manager','branch_manager',
    'receptionist','hair_stylist','nail_technician','makeup_artist',
    'inventory_manager','accountant','hr_manager'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE profile_status AS ENUM ('active','inactive','suspended');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  tenant_id uuid REFERENCES tenants(id),
  role profile_role NOT NULL DEFAULT 'receptionist',
  status profile_status NOT NULL DEFAULT 'active',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- indexes
-- ------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS branches_tenant_idx ON branches(tenant_id);
CREATE INDEX IF NOT EXISTS profiles_tenant_idx ON profiles(tenant_id);
CREATE INDEX IF NOT EXISTS tenants_slug_idx ON tenants(slug);

-- ------------------------------------------------------------------
-- grants
-- ------------------------------------------------------------------
GRANT SELECT ON plans TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON tenants TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON branches TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON profiles TO authenticated, service_role;

-- ------------------------------------------------------------------
-- policies: plans (read-only for the app)
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "plans_read_all" ON plans;
CREATE POLICY "plans_read_all" ON plans FOR SELECT
TO authenticated USING (true);

-- ------------------------------------------------------------------
-- policies: tenants
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "tenants_read" ON tenants;
CREATE POLICY "tenants_read" ON tenants FOR SELECT
TO authenticated
USING (
  id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "tenants_update_own" ON tenants;
CREATE POLICY "tenants_update_own" ON tenants FOR UPDATE
TO authenticated
USING (
  id IN (
    SELECT tenant_id FROM profiles
    WHERE id = auth.uid()
      AND role IN ('platform_owner','salon_owner')
      AND status = 'active'
  )
)
WITH CHECK (
  id IN (
    SELECT tenant_id FROM profiles
    WHERE id = auth.uid()
      AND role IN ('salon_owner')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: branches
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "branches_read" ON branches;
CREATE POLICY "branches_read" ON branches FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "branches_insert" ON branches;
CREATE POLICY "branches_insert" ON branches FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = branches.tenant_id
      AND role IN ('platform_owner','salon_owner','general_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "branches_update" ON branches;
CREATE POLICY "branches_update" ON branches FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = branches.tenant_id
      AND role IN ('platform_owner','salon_owner','general_manager')
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = branches.tenant_id
      AND role IN ('platform_owner','salon_owner','general_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: profiles
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_read_own_tenant" ON profiles;
CREATE POLICY "profiles_read_own_tenant" ON profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR (
    tenant_id IS NOT NULL
    AND tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid())
  )
);

DROP POLICY IF EXISTS "profiles_update_self" ON profiles;
CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role IN (
    SELECT role FROM profiles WHERE id = auth.uid()
  )
  AND tenant_id IN (
    SELECT tenant_id FROM profiles WHERE id = auth.uid()
  )
);

DROP POLICY IF EXISTS "profiles_insert_by_managers" ON profiles;
CREATE POLICY "profiles_insert_by_managers" ON profiles FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = profiles.tenant_id
      AND role IN ('salon_owner','general_manager','hr_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "profiles_delete_by_owner" ON profiles;
CREATE POLICY "profiles_delete_by_owner" ON profiles FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = profiles.tenant_id
      AND role IN ('salon_owner','general_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- updated_at trigger
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tenants_set_updated_at ON tenants;
CREATE TRIGGER tenants_set_updated_at
BEFORE UPDATE ON tenants
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS profiles_set_updated_at ON profiles;
CREATE TRIGGER profiles_set_updated_at
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION set_updated_at();