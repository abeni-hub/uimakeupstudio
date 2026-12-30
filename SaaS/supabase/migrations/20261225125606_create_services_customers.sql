/*
# BeautyOS operations: services, staff services, customers

1. Plain-English summary
- Adds the service catalog (hair, nails, makeup, other), the link between staff
  and the services they can perform, and the per-tenant customer CRM records.
- All rows carry tenant_id; the database refuses any read or write outside the
  signed-in staff member's own tenant.

2. New Tables
- `service_categories` (per tenant): id, tenant_id, name, sort_order.
  The platform also seeds defaults at provisioning time.
- `services`: id, tenant_id, category_id, name, description, image_url, price
  (numeric, in major currency units), duration_minutes, prep_minutes,
  cleanup_minutes, required_skill, is_bundle, is_active, created_at.
- `staff_services`: which employee can perform which service.
  Columns: staff_id (uuid, references profiles), service_id (uuid, references
  services), tenant_id (copy for policy scoping), primary key (staff_id, service_id).
- `customers`: id, tenant_id, full_name, phone, email, birthday, gender,
  notes, loyalty_points (integer default 0), preferred_services (jsonb),
  photo_consent (bool default false), is_active, created_at, updated_at.

3. Security
- RLS on all tables, scoped strictly to the signed-in staff member's tenant via
  profiles. No anon policies: the app requires sign-in.
- Read: same-tenant staff. Write: same-tenant staff with active status
  (managers and front-desk roles manage services; any active staff can create
  customers during registration).
- Column-level grants: clients cannot change tenant_id (it is set by explicit
  insert including tenant_id, but policies validate that it matches the
  caller's own tenant, so a forged tenant_id fails the WITH CHECK).

4. Important notes
- Prices are numeric(12,2) to avoid floating point money errors.
- phone has a per-tenant unique index to prevent duplicate customer records.
*/

-- ------------------------------------------------------------------
-- service_categories
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- services
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  category_id uuid REFERENCES service_categories(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text,
  image_url text,
  price numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  prep_minutes integer NOT NULL DEFAULT 0 CHECK (prep_minutes >= 0),
  cleanup_minutes integer NOT NULL DEFAULT 0 CHECK (cleanup_minutes >= 0),
  required_skill text,
  is_bundle boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE services ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- staff_services
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_services (
  staff_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  PRIMARY KEY (staff_id, service_id)
);

ALTER TABLE staff_services ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- customers
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  phone text,
  email text,
  birthday date,
  gender text,
  notes text,
  loyalty_points integer NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
  preferred_services jsonb NOT NULL DEFAULT '[]'::jsonb,
  photo_consent boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE customers ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS customers_tenant_phone_key
ON customers (tenant_id, phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS services_tenant_idx ON services(tenant_id);
CREATE INDEX IF NOT EXISTS customers_tenant_idx ON customers(tenant_id);
CREATE INDEX IF NOT EXISTS staff_services_tenant_idx ON staff_services(tenant_id);

-- ------------------------------------------------------------------
-- grants
-- ------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON service_categories TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON services TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON staff_services TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON customers TO authenticated, service_role;

-- ------------------------------------------------------------------
-- policies: service_categories
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "service_categories_read" ON service_categories;
CREATE POLICY "service_categories_read" ON service_categories FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "service_categories_insert" ON service_categories;
CREATE POLICY "service_categories_insert" ON service_categories FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = service_categories.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "service_categories_update" ON service_categories;
CREATE POLICY "service_categories_update" ON service_categories FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = service_categories.tenant_id
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = service_categories.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "service_categories_delete" ON service_categories;
CREATE POLICY "service_categories_delete" ON service_categories FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = service_categories.tenant_id
      AND role IN ('salon_owner','general_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: services
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "services_read" ON services;
CREATE POLICY "services_read" ON services FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "services_insert" ON services;
CREATE POLICY "services_insert" ON services FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = services.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "services_update" ON services;
CREATE POLICY "services_update" ON services FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = services.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager')
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = services.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "services_delete" ON services;
CREATE POLICY "services_delete" ON services FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = services.tenant_id
      AND role IN ('salon_owner')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: staff_services
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "staff_services_read" ON staff_services;
CREATE POLICY "staff_services_read" ON staff_services FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "staff_services_insert" ON staff_services;
CREATE POLICY "staff_services_insert" ON staff_services FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = staff_services.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','hr_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "staff_services_delete" ON staff_services;
CREATE POLICY "staff_services_delete" ON staff_services FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = staff_services.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','hr_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: customers
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "customers_read" ON customers;
CREATE POLICY "customers_read" ON customers FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "customers_insert" ON customers;
CREATE POLICY "customers_insert" ON customers FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = customers.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "customers_update" ON customers;
CREATE POLICY "customers_update" ON customers FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = customers.tenant_id
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = customers.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "customers_delete" ON customers;
CREATE POLICY "customers_delete" ON customers FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = customers.tenant_id
      AND role IN ('salon_owner','general_manager')
      AND status = 'active'
  )
);

DROP TRIGGER IF EXISTS customers_set_updated_at ON customers;
CREATE TRIGGER customers_set_updated_at
BEFORE UPDATE ON customers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();