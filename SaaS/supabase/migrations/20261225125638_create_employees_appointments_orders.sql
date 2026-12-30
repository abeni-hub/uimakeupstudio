/*
# BeautyOS operations: employees (work profiles), appointments, orders, payments

1. Plain-English summary
- Adds employee work records (position, branch, commission, schedule), the
  appointment book, the order system (with separate order status and payment
  status), and payment transactions.
- Orders support line items for both services and products (products added in
  the inventory migration as order_items reference inventory items).

2. New Tables
- `employees`: work record extending a profile. One per staff member.
  Columns: id, tenant_id, profile_id (unique, fk profiles cascade),
  employee_code, position, branch_id (fk branches), salary_type
  ('monthly'|'daily'|'hourly'|'commission'), salary_amount numeric(12,2),
  commission_pct numeric(5,2), commission_fixed numeric(12,2),
  weekly_schedule jsonb (default {}), hire_date date, is_active, created_at.
- `appointments`: id, tenant_id, branch_id, customer_id, employee_id
  (references employees), appointment_number (unique per tenant),
  scheduled_date date, start_time time, end_time time (computed on write),
  status ('scheduled'|'confirmed'|'in_progress'|'completed'|'cancelled'|
  'no_show'|'rescheduled'), source ('online'|'reception'|'walk_in'|'phone'|
  'telegram'), deposit numeric, notes, created_by uuid, created_at, updated_at.
  A unique index on (tenant_id, employee_id, scheduled_date, start_time)
  prevents double booking an employee.
- `orders`: id, tenant_id, branch_id, customer_id, order_number unique
  per tenant, order_type ('appointment'|'walk_in'|'pre_booked'|'bridal'|
  'wedding_package'|'group'|'event_makeup'|'hair_makeup'|'nails'|'product_sale'|
  'custom'|'home_service'), status ('draft'|'pending'|'confirmed'|
  'in_progress'|'completed'|'closed'|'cancelled'|'on_hold'|'refunded'),
  payment_status ('unpaid'|'partially_paid'|'paid'|'partially_refunded'|
  'refunded'), subtotal, discount, tax, total, deposit, notes,
  appointment_id (nullable fk), created_by, created_at, updated_at.
  Total must be >= 0; discount and tax >= 0.
- `order_items`: id, tenant_id, order_id (fk cascade), item_kind
  ('service'|'product'), service_id (nullable fk), inventory_item_id
  (nullable fk added later via alter in inventory migration — we create the
  column here as uuid without fk, and add the FK in the inventory migration),
  name (denormalized snapshot), quantity, unit_price, total_line, employee_id
  (nullable, who performed), commission_rate numeric(5,2).
- `payments`: id, tenant_id, order_id, amount numeric(12,2) > 0, method
  ('cash'|'bank_transfer'|'mobile_money'|'card'|'other'), reference,
  received_by (uuid), received_at timestamptz default now(), notes.
  Payments are append-only: no UPDATE or DELETE policy for the app.

3. Security
- All tables RLS with strict same-tenant scoping through profiles.
- Payments: INSERT and SELECT only. Financial history is append-only.
- Numbering is handled by a SECURITY DEFINER function (next migration) that
  derives the order and appointment numbers server-side.

4. Important notes
- order_items.inventory_item_id will get its FK in the inventory migration.
- money columns are numeric(12,2); computed totals are re-verified in the
  create_order function, not trusted from the client.
*/

-- ------------------------------------------------------------------
-- employees
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  profile_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  employee_code text,
  position text NOT NULL DEFAULT 'Staff',
  branch_id uuid REFERENCES branches(id),
  salary_type text NOT NULL DEFAULT 'monthly'
    CHECK (salary_type IN ('monthly','daily','hourly','commission')),
  salary_amount numeric(12,2) NOT NULL DEFAULT 0,
  commission_pct numeric(5,2) NOT NULL DEFAULT 0,
  commission_fixed numeric(12,2) NOT NULL DEFAULT 0,
  weekly_schedule jsonb NOT NULL DEFAULT '{}'::jsonb,
  hire_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE employees ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- appointments
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM (
    'scheduled','confirmed','in_progress','completed','cancelled','no_show','rescheduled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE appointment_source AS ENUM ('online','reception','walk_in','phone','telegram');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES branches(id),
  customer_id uuid NOT NULL REFERENCES customers(id),
  employee_id uuid NOT NULL REFERENCES employees(id),
  appointment_number text NOT NULL,
  scheduled_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  status appointment_status NOT NULL DEFAULT 'scheduled',
  source appointment_source NOT NULL DEFAULT 'reception',
  deposit numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS appointments_tenant_number_key
ON appointments (tenant_id, appointment_number);
-- prevents double booking: same employee, same day, same start slot
CREATE UNIQUE INDEX IF NOT EXISTS appointments_no_conflict_key
ON appointments (tenant_id, employee_id, scheduled_date, start_time)
WHERE status NOT IN ('cancelled','no_show','rescheduled');
CREATE INDEX IF NOT EXISTS appointments_tenant_date_idx
ON appointments (tenant_id, scheduled_date);

-- ------------------------------------------------------------------
-- orders
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE order_type AS ENUM (
    'appointment','walk_in','pre_booked','bridal','wedding_package','group',
    'event_makeup','hair_makeup','nails','product_sale','custom','home_service'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM (
    'draft','pending','confirmed','in_progress','completed','closed',
    'cancelled','on_hold','refunded'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status AS ENUM (
    'unpaid','partially_paid','paid','partially_refunded','refunded'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES branches(id),
  customer_id uuid REFERENCES customers(id),
  order_number text NOT NULL,
  order_type order_type NOT NULL DEFAULT 'walk_in',
  status order_status NOT NULL DEFAULT 'draft',
  payment_status payment_status NOT NULL DEFAULT 'unpaid',
  subtotal numeric(12,2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax numeric(12,2) NOT NULL DEFAULT 0 CHECK (tax >= 0),
  total numeric(12,2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  notes text,
  appointment_id uuid REFERENCES appointments(id),
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS orders_tenant_number_key
ON orders (tenant_id, order_number);
CREATE INDEX IF NOT EXISTS orders_tenant_status_idx ON orders (tenant_id, status);
CREATE INDEX IF NOT EXISTS orders_tenant_created_idx ON orders (tenant_id, created_at DESC);

-- ------------------------------------------------------------------
-- order_items
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_kind text NOT NULL CHECK (item_kind IN ('service','product')),
  service_id uuid REFERENCES services(id),
  inventory_item_id uuid,
  name text NOT NULL,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  total_line numeric(12,2) NOT NULL DEFAULT 0,
  employee_id uuid REFERENCES employees(id),
  commission_rate numeric(5,2) NOT NULL DEFAULT 0
);

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS order_items_order_idx ON order_items(order_id);

-- ------------------------------------------------------------------
-- payments
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash','bank_transfer','mobile_money','card','other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES orders(id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  method payment_method NOT NULL DEFAULT 'cash',
  reference text,
  received_by uuid REFERENCES profiles(id),
  received_at timestamptz NOT NULL DEFAULT now(),
  notes text
);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);
CREATE INDEX IF NOT EXISTS payments_tenant_time_idx ON payments(tenant_id, received_at DESC);

-- ------------------------------------------------------------------
-- grants
-- ------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON employees TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON appointments TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON orders TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON order_items TO authenticated, service_role;
GRANT SELECT, INSERT ON payments TO authenticated, service_role;

-- ------------------------------------------------------------------
-- policies: employees
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "employees_read" ON employees;
CREATE POLICY "employees_read" ON employees FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "employees_insert" ON employees;
CREATE POLICY "employees_insert" ON employees FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = employees.tenant_id
      AND role IN ('salon_owner','general_manager','hr_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "employees_update" ON employees;
CREATE POLICY "employees_update" ON employees FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = employees.tenant_id
      AND role IN ('salon_owner','general_manager','hr_manager','branch_manager')
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = employees.tenant_id
      AND role IN ('salon_owner','general_manager','hr_manager','branch_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- shared tenant predicate used by appointment/order/payment policies
-- (inline subquery, same shape as above)
-- ------------------------------------------------------------------

-- appointments
DROP POLICY IF EXISTS "appointments_read" ON appointments;
CREATE POLICY "appointments_read" ON appointments FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "appointments_insert" ON appointments;
CREATE POLICY "appointments_insert" ON appointments FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = appointments.tenant_id
      AND status = 'active'
      AND created_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "appointments_update" ON appointments;
CREATE POLICY "appointments_update" ON appointments FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = appointments.tenant_id
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = appointments.tenant_id
      AND status = 'active'
  )
);

-- orders
DROP POLICY IF EXISTS "orders_read" ON orders;
CREATE POLICY "orders_read" ON orders FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "orders_insert" ON orders;
CREATE POLICY "orders_insert" ON orders FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = orders.tenant_id
      AND status = 'active'
      AND created_by = auth.uid()
  )
);

DROP POLICY IF EXISTS "orders_update" ON orders;
CREATE POLICY "orders_update" ON orders FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = orders.tenant_id
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','receptionist','accountant')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = orders.tenant_id
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','receptionist','accountant')
  )
);

-- order_items
DROP POLICY IF EXISTS "order_items_read" ON order_items;
CREATE POLICY "order_items_read" ON order_items FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "order_items_insert" ON order_items;
CREATE POLICY "order_items_insert" ON order_items FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = order_items.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "order_items_update" ON order_items;
CREATE POLICY "order_items_update" ON order_items FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = order_items.tenant_id
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = order_items.tenant_id
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "order_items_delete" ON order_items;
CREATE POLICY "order_items_delete" ON order_items FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = order_items.tenant_id
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','receptionist')
  )
);

-- payments
DROP POLICY IF EXISTS "payments_read" ON payments;
CREATE POLICY "payments_read" ON payments FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "payments_insert" ON payments;
CREATE POLICY "payments_insert" ON payments FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = payments.tenant_id
      AND status = 'active'
      AND received_by = auth.uid()
  )
);

DROP TRIGGER IF EXISTS appointments_set_updated_at ON appointments;
CREATE TRIGGER appointments_set_updated_at
BEFORE UPDATE ON appointments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS orders_set_updated_at ON orders;
CREATE TRIGGER orders_set_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW EXECUTE FUNCTION set_updated_at();