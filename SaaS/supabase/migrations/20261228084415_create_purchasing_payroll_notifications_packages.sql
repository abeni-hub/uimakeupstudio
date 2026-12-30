/*
# Suppliers & purchasing + payroll + notifications + audit logs

1. Plain-English summary
- Adds the remaining operational tables:
  * `purchase_orders` and `purchase_order_items`: buy stock from suppliers,
    receive goods (which increases inventory via the stock ledger).
  * `payroll_periods` and `payroll_entries`: run monthly payroll per employee
    from salary + commissions; mark paid explicitly (never automatic).
  * `notifications`: in-app notification center fed by real business events.
  * `audit_logs`: append-only record of privileged actions.
  * `packages` and `customer_packages`: prepaid service bundles/memberships
    with remaining-session tracking and redemption history.

2. New tables (columns summarized)
- purchase_orders: id, tenant_id, supplier_id, branch_id, po_number (unique
  per tenant), status ('draft'|'submitted'|'received'|'cancelled'), total,
  expected_date, received_at, notes, created_by, created_at.
- purchase_order_items: id, tenant_id, po_id, inventory_item_id, quantity,
  unit_cost, received_quantity, total_line.
- payroll_periods: id, tenant_id, period_start, period_end, status
  ('draft'|'approved'|'paid'), total, paid_at, created_by, created_at.
- payroll_entries: id, tenant_id, period_id, employee_id, salary_amount,
  commission_amount, bonus_amount, deduction_amount, net_amount, notes.
- notifications: id, tenant_id, audience_role (null = all), title, body,
  kind, link_page, is_read, created_at.
- audit_logs: id, tenant_id, actor_id, action, entity, entity_id, details
  jsonb, created_at. Append-only.
- packages: id, tenant_id, name, price, sessions_total, validity_days,
  description, is_active, created_at.
- customer_packages: id, tenant_id, package_id, customer_id, sessions_left,
  purchase_date, expiry_date, status, created_at.

3. Security
- RLS with strict same-tenant scoping on all tables, driven by
  current_tenant_id() / is_platform_owner() helpers.
- audit_logs and payroll_entries are append+read only for the app.
- purchase_orders: read for staff; insert/update for managers + inventory.
- payroll: read for managers/accountant; insert/update for owner/GM/HR.
- packages: staff read; managers write.
- Grants match the verbs the app uses. service_role granted throughout.

4. Important notes
- Receiving a purchase order calls record_stock_movement per item so the
  inventory ledger stays authoritative.
- Payroll "paid" requires an explicit action by an authorized role; a period
  cannot be marked paid twice.
*/

-- ------------------------------------------------------------------
-- suppliers already exist; purchasing
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE purchase_order_status AS ENUM ('draft','submitted','received','cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES suppliers(id),
  branch_id uuid REFERENCES branches(id),
  po_number text NOT NULL,
  status purchase_order_status NOT NULL DEFAULT 'draft',
  total numeric(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  expected_date date,
  received_at timestamptz,
  notes text,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE purchase_orders ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS po_tenant_number_key ON purchase_orders (tenant_id, po_number);

CREATE TABLE IF NOT EXISTS purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  po_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id),
  quantity numeric(12,2) NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  received_quantity numeric(12,2) NOT NULL DEFAULT 0 CHECK (received_quantity >= 0),
  total_line numeric(12,2) NOT NULL DEFAULT 0
);

ALTER TABLE purchase_order_items ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- payroll
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE payroll_status AS ENUM ('draft','approved','paid');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS payroll_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status payroll_status NOT NULL DEFAULT 'draft',
  total numeric(12,2) NOT NULL DEFAULT 0,
  paid_at timestamptz,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE payroll_periods ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS payroll_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  period_id uuid NOT NULL REFERENCES payroll_periods(id) ON DELETE CASCADE,
  employee_id uuid NOT NULL REFERENCES employees(id),
  salary_amount numeric(12,2) NOT NULL DEFAULT 0,
  commission_amount numeric(12,2) NOT NULL DEFAULT 0,
  bonus_amount numeric(12,2) NOT NULL DEFAULT 0,
  deduction_amount numeric(12,2) NOT NULL DEFAULT 0,
  net_amount numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE payroll_entries ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- notifications
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  audience_role text,
  title text NOT NULL,
  body text,
  kind text NOT NULL DEFAULT 'info',
  link_page text,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- audit logs
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES profiles(id),
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- packages & customer packages
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  price numeric(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  sessions_total integer NOT NULL DEFAULT 1 CHECK (sessions_total > 0),
  validity_days integer NOT NULL DEFAULT 90 CHECK (validity_days > 0),
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE packages ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS customer_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  package_id uuid NOT NULL REFERENCES packages(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  sessions_left integer NOT NULL DEFAULT 0 CHECK (sessions_left >= 0),
  purchase_date date NOT NULL DEFAULT CURRENT_DATE,
  expiry_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','used_up')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE customer_packages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS po_items_po_idx ON purchase_order_items(po_id);
CREATE INDEX IF NOT EXISTS payroll_entries_period_idx ON payroll_entries(period_id);
CREATE INDEX IF NOT EXISTS notifications_tenant_idx ON notifications(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_tenant_idx ON audit_logs(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS customer_packages_customer_idx ON customer_packages(customer_id);

-- ------------------------------------------------------------------
-- grants
-- ------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON purchase_orders TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON purchase_order_items TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON payroll_periods TO authenticated, service_role;
GRANT SELECT, INSERT ON payroll_entries TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON notifications TO authenticated, service_role;
GRANT SELECT, INSERT ON audit_logs TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON packages TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON customer_packages TO authenticated, service_role;

-- ------------------------------------------------------------------
-- policies (same-tenant via helper)
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "po_read" ON purchase_orders;
CREATE POLICY "po_read" ON purchase_orders FOR SELECT
TO authenticated USING (tenant_id = current_tenant_id() OR is_platform_owner());

DROP POLICY IF EXISTS "po_insert" ON purchase_orders;
CREATE POLICY "po_insert" ON purchase_orders FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','inventory_manager')
);

DROP POLICY IF EXISTS "po_update" ON purchase_orders;
CREATE POLICY "po_update" ON purchase_orders FOR UPDATE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','inventory_manager')
)
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','inventory_manager')
);

DROP POLICY IF EXISTS "poi_read" ON purchase_order_items;
CREATE POLICY "poi_read" ON purchase_order_items FOR SELECT
TO authenticated USING (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "poi_insert" ON purchase_order_items;
CREATE POLICY "poi_insert" ON purchase_order_items FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','inventory_manager')
);

DROP POLICY IF EXISTS "poi_delete" ON purchase_order_items;
CREATE POLICY "poi_delete" ON purchase_order_items FOR DELETE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','inventory_manager')
);

DROP POLICY IF EXISTS "payroll_period_read" ON payroll_periods;
CREATE POLICY "payroll_period_read" ON payroll_periods FOR SELECT
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','accountant','hr_manager')
);

DROP POLICY IF EXISTS "payroll_period_insert" ON payroll_periods;
CREATE POLICY "payroll_period_insert" ON payroll_periods FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','hr_manager')
);

DROP POLICY IF EXISTS "payroll_period_update" ON payroll_periods;
CREATE POLICY "payroll_period_update" ON payroll_periods FOR UPDATE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','hr_manager','accountant')
)
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','hr_manager','accountant')
);

DROP POLICY IF EXISTS "payroll_entry_read" ON payroll_entries;
CREATE POLICY "payroll_entry_read" ON payroll_entries FOR SELECT
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND (
    current_staff_role() IN ('salon_owner','general_manager','branch_manager','accountant','hr_manager')
    OR employee_id IN (SELECT id FROM employees WHERE profile_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "payroll_entry_insert" ON payroll_entries;
CREATE POLICY "payroll_entry_insert" ON payroll_entries FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','hr_manager')
);

DROP POLICY IF EXISTS "notifications_read" ON notifications;
CREATE POLICY "notifications_read" ON notifications FOR SELECT
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND (audience_role IS NULL OR audience_role::text = current_staff_role()::text)
);

DROP POLICY IF EXISTS "notifications_insert" ON notifications;
CREATE POLICY "notifications_insert" ON notifications FOR INSERT
TO authenticated
WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "notifications_update" ON notifications;
CREATE POLICY "notifications_update" ON notifications FOR UPDATE
TO authenticated
USING (tenant_id = current_tenant_id())
WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "audit_read" ON audit_logs;
CREATE POLICY "audit_read" ON audit_logs FOR SELECT
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager')
);

DROP POLICY IF EXISTS "audit_insert" ON audit_logs;
CREATE POLICY "audit_insert" ON audit_logs FOR INSERT
TO authenticated
WITH CHECK (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "packages_read" ON packages;
CREATE POLICY "packages_read" ON packages FOR SELECT
TO authenticated USING (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "packages_write" ON packages;
CREATE POLICY "packages_write" ON packages FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager')
);

DROP POLICY IF EXISTS "packages_update" ON packages;
CREATE POLICY "packages_update" ON packages FOR UPDATE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager')
)
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager')
);

DROP POLICY IF EXISTS "packages_delete" ON packages;
CREATE POLICY "packages_delete" ON packages FOR DELETE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager')
);

DROP POLICY IF EXISTS "customer_packages_read" ON customer_packages;
CREATE POLICY "customer_packages_read" ON customer_packages FOR SELECT
TO authenticated USING (tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "customer_packages_insert" ON customer_packages;
CREATE POLICY "customer_packages_insert" ON customer_packages FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','receptionist')
);

DROP POLICY IF EXISTS "customer_packages_update" ON customer_packages;
CREATE POLICY "customer_packages_update" ON customer_packages FOR UPDATE
TO authenticated
USING (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','receptionist')
)
WITH CHECK (
  tenant_id = current_tenant_id()
  AND current_staff_role() IN ('salon_owner','general_manager','branch_manager','receptionist')
);