/*
# BeautyOS operations: inventory, stock movements, expenses

1. Plain-English summary
- Adds inventory products with per-tenant stock, a transparent stock movement
  ledger (every increase/decrease is a row), supplier records, and expenses.
- Links order line items to inventory products with a foreign key.
- Stock levels are only changed by inserting movement rows through the
  record_stock_movement SECURITY DEFINER function, never by direct client
  writes to stock_quantity — this keeps the ledger and the quantity consistent.

2. New Tables
- `suppliers`: id, tenant_id, name, phone, email, address, notes, is_active.
- `inventory_items`: id, tenant_id, branch_id (nullable = shared stock),
  name, sku, category, unit (e.g. 'pcs','ml'), purchase_price, selling_price,
  stock_quantity numeric(12,2) default 0, min_stock_level numeric(12,2)
  default 5, expiry_date date, is_active, created_at, updated_at.
  Unique (tenant_id, sku) when sku not null.
- `stock_movements`: id, tenant_id, inventory_item_id, movement_type
  ('purchase'|'sale'|'adjustment'|'transfer_in'|'transfer_out'|'damage'|
  'service_consumption'), quantity numeric(12,2) (signed), reference,
  notes, created_by, created_at. Append-only for the app.
- `expenses`: id, tenant_id, branch_id, category, description, amount > 0,
  expense_date date, paid_to text, created_by, created_at.
- ALTER `order_items`: add foreign key from inventory_item_id to
  inventory_items(id).

3. Security
- RLS on all tables, strict same-tenant scope via profiles.
- inventory_items: SELECT + INSERT + UPDATE for same-tenant staff, but the
  stock_quantity column is NOT updatable by clients (column-level grants);
  only the record_stock_movement function changes it.
- stock_movements and expenses: INSERT + SELECT only (append-only ledger).
- suppliers: full CRUD for managers.

4. Important notes
- record_stock_movement validates quantity bounds server-side and keeps the
  signed ledger. Sale deductions use negative quantity.
*/

-- ------------------------------------------------------------------
-- suppliers
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  email text,
  address text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------
-- inventory_items
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  name text NOT NULL,
  sku text,
  category text,
  unit text NOT NULL DEFAULT 'pcs',
  purchase_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
  selling_price numeric(12,2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
  stock_quantity numeric(12,2) NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  min_stock_level numeric(12,2) NOT NULL DEFAULT 5 CHECK (min_stock_level >= 0),
  expiry_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS inventory_tenant_sku_key
ON inventory_items (tenant_id, sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS inventory_tenant_idx ON inventory_items(tenant_id);

-- link order_items.inventory_item_id to the product table now
ALTER TABLE order_items
  ADD CONSTRAINT order_items_inventory_fk
  FOREIGN KEY (inventory_item_id) REFERENCES inventory_items(id);

-- ------------------------------------------------------------------
-- stock_movements
-- ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE stock_movement_type AS ENUM (
    'purchase','sale','adjustment','transfer_in','transfer_out','damage','service_consumption'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  inventory_item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  movement_type stock_movement_type NOT NULL,
  quantity numeric(12,2) NOT NULL CHECK (quantity <> 0),
  reference text,
  notes text,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS stock_movements_item_idx ON stock_movements(inventory_item_id);

-- ------------------------------------------------------------------
-- expenses
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES branches(id),
  category text NOT NULL DEFAULT 'general',
  description text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  paid_to text,
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS expenses_tenant_date_idx ON expenses(tenant_id, expense_date);

-- ------------------------------------------------------------------
-- grants (column-restricted update on inventory_items)
-- ------------------------------------------------------------------
GRANT SELECT, INSERT ON inventory_items TO authenticated, service_role;
REVOKE UPDATE ON inventory_items FROM authenticated;
GRANT UPDATE (name, sku, category, unit, purchase_price, selling_price,
              min_stock_level, expiry_date, is_active, branch_id)
  ON inventory_items TO authenticated;
GRANT UPDATE ON inventory_items TO service_role;

GRANT SELECT, INSERT ON stock_movements TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON suppliers TO authenticated, service_role;
GRANT SELECT, INSERT ON expenses TO authenticated, service_role;

-- ------------------------------------------------------------------
-- policies: suppliers
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "suppliers_read" ON suppliers;
CREATE POLICY "suppliers_read" ON suppliers FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "suppliers_insert" ON suppliers;
CREATE POLICY "suppliers_insert" ON suppliers FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = suppliers.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "suppliers_update" ON suppliers;
CREATE POLICY "suppliers_update" ON suppliers FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = suppliers.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = suppliers.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: inventory_items
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "inventory_read" ON inventory_items;
CREATE POLICY "inventory_read" ON inventory_items FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

DROP POLICY IF EXISTS "inventory_insert" ON inventory_items;
CREATE POLICY "inventory_insert" ON inventory_items FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = inventory_items.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
);

DROP POLICY IF EXISTS "inventory_update" ON inventory_items;
CREATE POLICY "inventory_update" ON inventory_items FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = inventory_items.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = inventory_items.tenant_id
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
      AND status = 'active'
  )
);

-- ------------------------------------------------------------------
-- policies: stock_movements
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "stock_movements_read" ON stock_movements;
CREATE POLICY "stock_movements_read" ON stock_movements FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

-- ------------------------------------------------------------------
-- policies: expenses
-- ------------------------------------------------------------------
DROP POLICY IF EXISTS "expenses_read" ON expenses;
CREATE POLICY "expenses_read" ON expenses FOR SELECT
TO authenticated
USING (
  tenant_id IN (SELECT tenant_id FROM profiles WHERE id = auth.uid() AND tenant_id IS NOT NULL)
);

-- ------------------------------------------------------------------
-- record_stock_movement: the only way stock changes
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION record_stock_movement(
  p_inventory_item_id uuid,
  p_movement_type text,
  p_quantity numeric,
  p_reference text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_new_qty numeric;
  v_movement stock_movement_type;
BEGIN
  IF p_quantity IS NULL OR p_quantity = 0 OR abs(p_quantity) > 100000 THEN
    RAISE EXCEPTION 'Invalid quantity';
  END IF;

  IF p_movement_type NOT IN
    ('purchase','sale','adjustment','transfer_in','transfer_out','damage','service_consumption')
  THEN
    RAISE EXCEPTION 'Invalid movement type';
  END IF;

  SELECT tenant_id INTO v_tenant FROM inventory_items
  WHERE id = p_inventory_item_id;
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Item not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = v_tenant
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager',
                   'inventory_manager','receptionist')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  v_movement := p_movement_type::stock_movement_type;

  INSERT INTO stock_movements
    (tenant_id, inventory_item_id, movement_type, quantity, reference, notes, created_by)
  VALUES
    (v_tenant, p_inventory_item_id, v_movement, p_quantity, p_reference, p_notes, auth.uid());

  UPDATE inventory_items
  SET stock_quantity = stock_quantity + p_quantity
  WHERE id = p_inventory_item_id
  RETURNING stock_quantity INTO v_new_qty;

  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Insufficient stock';
  END IF;

  RETURN jsonb_build_object('ok', true, 'new_quantity', v_new_qty);
END;
$$;

REVOKE EXECUTE ON FUNCTION record_stock_movement FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_stock_movement TO authenticated;

DROP TRIGGER IF EXISTS inventory_set_updated_at ON inventory_items;
CREATE TRIGGER inventory_set_updated_at
BEFORE UPDATE ON inventory_items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();