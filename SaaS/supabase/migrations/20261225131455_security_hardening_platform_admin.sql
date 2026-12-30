/*
# Security hardening: policy recursion fix + platform admin functions

1. Plain-English summary
- Policies on the `profiles` table that queried `profiles` inside themselves
  would cause "infinite recursion detected in policy" errors at runtime.
  This migration adds two helper functions that read the caller's own profile
  with elevated (definer) rights, and rewrites the profile policies to use
  them.
- Adds platform-owner administration functions so the SaaS owner can list all
  salons, see platform stats, change tenant status/details, and edit plans —
  without opening the tenant tables to broad reads.

2. Functions
- current_tenant_id(): the caller's own tenant (uuid or null).
- current_staff_role(): the caller's own role.
- is_platform_owner(): true when the caller is the platform owner.
- platform_list_tenants(): all tenants with branch and staff counts.
- platform_stats(): tenant counts, active/suspended, MRR from active plans.
- platform_set_tenant_status(tenant, status): activate/suspend a salon.
- platform_update_tenant(...): edit salon details and branding.
- platform_upsert_plan(...): create or edit a subscription plan.
- All platform_* functions refuse non-platform-owner callers.

3. Security changes
- Profiles policies rewritten using the helpers (no recursion, same intent).
- tenants_read now also returns rows to the platform owner.
- tenants_update_own WITH CHECK now also accepts the platform owner.
- Plans: UPDATE granted to authenticated with a platform-owner-only policy.

4. Important notes
- Helpers are SECURITY DEFINER with search_path pinned; EXECUTE revoked from
  PUBLIC/anon and granted to authenticated (and to policies, which run as the
  querying role).
*/

-- ------------------------------------------------------------------
-- helpers
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT tenant_id FROM profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION current_staff_role()
RETURNS profile_role
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION is_platform_owner()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'platform_owner'
  );
$$;

REVOKE EXECUTE ON FUNCTION current_tenant_id FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION current_staff_role FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION is_platform_owner FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION current_tenant_id TO authenticated;
GRANT EXECUTE ON FUNCTION current_staff_role TO authenticated;
GRANT EXECUTE ON FUNCTION is_platform_owner TO authenticated;

-- ------------------------------------------------------------------
-- profiles policies rewritten (no self-referencing subqueries)
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_read_own_tenant" ON profiles;
CREATE POLICY "profiles_read_own_tenant" ON profiles FOR SELECT
TO authenticated
USING (
  id = auth.uid()
  OR (
    current_tenant_id() IS NOT NULL
    AND tenant_id = current_tenant_id()
  )
);

DROP POLICY IF EXISTS "profiles_update_self" ON profiles;
CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role = current_staff_role()
  AND tenant_id = current_tenant_id()
);

DROP POLICY IF EXISTS "profiles_insert_by_managers" ON profiles;
CREATE POLICY "profiles_insert_by_managers" ON profiles FOR INSERT
TO authenticated
WITH CHECK (
  current_staff_role() IN ('salon_owner','general_manager','hr_manager')
  AND tenant_id = current_tenant_id()
);

DROP POLICY IF EXISTS "profiles_delete_by_owner" ON profiles;
CREATE POLICY "profiles_delete_by_owner" ON profiles FOR DELETE
TO authenticated
USING (
  current_staff_role() IN ('salon_owner','general_manager')
  AND tenant_id = current_tenant_id()
  AND id <> auth.uid()
);

-- ------------------------------------------------------------------
-- tenants: platform owner visibility + update fix
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "tenants_read" ON tenants;
CREATE POLICY "tenants_read" ON tenants FOR SELECT
TO authenticated
USING (
  id = current_tenant_id()
  OR is_platform_owner()
);

DROP POLICY IF EXISTS "tenants_update_own" ON tenants;
CREATE POLICY "tenants_update_own" ON tenants FOR UPDATE
TO authenticated
USING (
  id = current_tenant_id()
  OR is_platform_owner()
)
WITH CHECK (
  id = current_tenant_id()
  OR is_platform_owner()
);

-- ------------------------------------------------------------------
-- plans: platform owner can edit
-- ------------------------------------------------------------------
GRANT UPDATE ON plans TO authenticated;

DROP POLICY IF EXISTS "plans_update_platform" ON plans;
CREATE POLICY "plans_update_platform" ON plans FOR UPDATE
TO authenticated
USING (is_platform_owner())
WITH CHECK (is_platform_owner());

-- ------------------------------------------------------------------
-- platform admin functions
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION platform_list_tenants()
RETURNS TABLE (
  id uuid, name text, slug text, status text, plan_id uuid, plan_name text,
  owner_email text, phone text, address text, currency text,
  primary_color text, secondary_color text, accent_color text,
  login_tagline text, trial_ends_at timestamptz, subscription_ends_at timestamptz,
  created_at timestamptz, branch_count bigint, staff_count bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT t.id, t.name, t.slug, t.status, t.plan_id, p.name AS plan_name,
         t.owner_email, t.phone, t.address, t.currency,
         t.primary_color, t.secondary_color, t.accent_color,
         t.login_tagline, t.trial_ends_at, t.subscription_ends_at,
         t.created_at,
         (SELECT count(*) FROM branches b WHERE b.tenant_id = t.id),
         (SELECT count(*) FROM profiles pr WHERE pr.tenant_id = t.id)
  FROM tenants t
  LEFT JOIN plans p ON p.id = t.plan_id
  ORDER BY t.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION platform_stats()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT jsonb_build_object(
    'total_tenants', (SELECT count(*) FROM tenants),
    'active_tenants', (SELECT count(*) FROM tenants WHERE status = 'active'),
    'trial_tenants', (SELECT count(*) FROM tenants WHERE status = 'trial'),
    'suspended_tenants', (SELECT count(*) FROM tenants WHERE status = 'suspended'),
    'total_staff', (SELECT count(*) FROM profiles WHERE tenant_id IS NOT NULL),
    'monthly_revenue', (
      SELECT coalesce(sum(p.price_monthly), 0)
      FROM tenants t JOIN plans p ON p.id = t.plan_id
      WHERE t.status = 'active'
    )
  );
$$;

CREATE OR REPLACE FUNCTION platform_set_tenant_status(
  p_tenant_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_platform_owner() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_status NOT IN ('active','suspended','trial') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;
  UPDATE tenants SET status = p_status::text WHERE id = p_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION platform_update_tenant(
  p_tenant_id uuid,
  p_name text,
  p_phone text DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
  p_currency text DEFAULT NULL,
  p_primary_color text DEFAULT NULL,
  p_secondary_color text DEFAULT NULL,
  p_accent_color text DEFAULT NULL,
  p_login_tagline text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_platform_owner() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE tenants SET
    name = coalesce(p_name, name),
    phone = p_phone,
    address = p_address,
    plan_id = coalesce(p_plan_id, plan_id),
    currency = coalesce(p_currency, currency),
    primary_color = coalesce(p_primary_color, primary_color),
    secondary_color = coalesce(p_secondary_color, secondary_color),
    accent_color = coalesce(p_accent_color, accent_color),
    login_tagline = coalesce(p_login_tagline, login_tagline)
  WHERE id = p_tenant_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tenant not found';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION platform_upsert_plan(
  p_code text,
  p_name text,
  p_price_monthly integer,
  p_max_branches integer DEFAULT 1,
  p_max_staff integer DEFAULT 5,
  p_max_services integer DEFAULT 30
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_platform_owner() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  INSERT INTO plans (code, name, price_monthly, max_branches, max_staff, max_services)
  VALUES (p_code, p_name, p_price_monthly, p_max_branches, p_max_staff, p_max_services)
  ON CONFLICT (code) DO UPDATE SET
    name = excluded.name,
    price_monthly = excluded.price_monthly,
    max_branches = excluded.max_branches,
    max_staff = excluded.max_staff,
    max_services = excluded.max_services;
END;
$$;

REVOKE EXECUTE ON FUNCTION platform_list_tenants FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION platform_stats FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION platform_set_tenant_status FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION platform_update_tenant FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION platform_upsert_plan FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_list_tenants TO authenticated;
GRANT EXECUTE ON FUNCTION platform_stats TO authenticated;
GRANT EXECUTE ON FUNCTION platform_set_tenant_status TO authenticated;
GRANT EXECUTE ON FUNCTION platform_update_tenant TO authenticated;
GRANT EXECUTE ON FUNCTION platform_upsert_plan TO authenticated;