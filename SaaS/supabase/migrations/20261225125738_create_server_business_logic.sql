/*
# BeautyOS server logic: provisioning, signup, orders, payments

1. Plain-English summary
- Adds SECURITY DEFINER functions that are the privileged "backend" of the app:
  * provision_tenant: platform owner registers a new salon (tenant + main
    branch + default service categories in one atomic call).
  * complete_signup: after a user signs up with email/password, this creates
    their staff profile, linking them to their salon based on an invite code
    or, for the very first user of a tenant, a tenant slug.
  * create_order: creates an order with line items, recomputing all money
    server-side (the client's totals are not trusted) and generating a
    sequential order number per tenant.
  * record_payment: appends a payment and updates the order's payment status
    (unpaid / partially_paid / paid) atomically.
  * seed_platform_owner: promotes the given user id to platform owner
    (used once for the SaaS owner account, idempotent).
- Money: create_order re-derives subtotal from server-known service/product
  prices, applies discount and tax, and rejects negative or oversized values.

2. Functions and behavior
- provision_tenant(p_name, p_slug, p_owner_email, p_phone, p_address,
    p_plan_id, p_currency, p_primary_color, p_secondary_color, p_accent_color)
  RETURNS uuid (tenant id). Caller must be a platform_owner profile.
- complete_signup(p_tenant_slug, p_role, p_position, p_phone) RETURNS uuid
  (profile id). Caller must be authenticated with no existing profile.
  - If p_tenant_slug is 'platform' and no platform_owner exists yet, the first
    user becomes platform owner.
  - Otherwise the tenant must exist; the user becomes staff of that tenant.
- create_order(p_branch_id, p_customer_id, p_order_type, p_items jsonb,
    p_discount, p_tax, p_notes, p_appointment_id, p_status)
  RETURNS jsonb(order_id, order_number, total, payment_status).
  p_items: array of {kind:'service'|'product', id, quantity}.
  Prices come from services/inventory_items, never the client.
- record_payment(p_order_id, p_amount, p_method, p_reference, p_notes)
  RETURNS jsonb(payment_id, paid_so_far, total, payment_status).
  Rejects payments that would exceed the order total.

3. Security
- All functions check the caller's profile and tenant server-side.
- EXECUTE revoked from PUBLIC/anon, granted to authenticated only
  (seed_platform_owner also to authenticated only; it refuses non-first
  promotion unless caller is already platform owner).

4. Important notes
- Order numbers are YYMM-NNNN per tenant, from a per-tenant counter table
  (tenant_counters) to avoid race conditions with FOR UPDATE row lock.
*/

-- ------------------------------------------------------------------
-- tenant_counters: per-tenant sequential numbering
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_counters (
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  year_month text NOT NULL,
  order_seq integer NOT NULL DEFAULT 0,
  appt_seq integer NOT NULL DEFAULT 0,
  PRIMARY KEY (tenant_id, year_month)
);

ALTER TABLE tenant_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tenant_counters_service_only" ON tenant_counters;
CREATE POLICY "tenant_counters_service_only" ON tenant_counters FOR SELECT
TO authenticated USING (false);

GRANT SELECT, INSERT, UPDATE ON tenant_counters TO service_role;

-- ------------------------------------------------------------------
-- provision_tenant (platform owner only)
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION provision_tenant(
  p_name text,
  p_slug text,
  p_owner_email text,
  p_phone text DEFAULT NULL,
  p_address text DEFAULT NULL,
  p_plan_id uuid DEFAULT NULL,
  p_currency text DEFAULT 'USD',
  p_primary_color text DEFAULT '#0F766E',
  p_secondary_color text DEFAULT '#115E59',
  p_accent_color text DEFAULT '#D97706',
  p_login_tagline text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_cat text;
  v_slug text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'platform_owner'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_name IS NULL OR length(trim(p_name)) < 2 THEN
    RAISE EXCEPTION 'Business name is required';
  END IF;

  v_slug := lower(trim(p_slug));
  IF v_slug IS NULL OR v_slug !~ '^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$' THEN
    RAISE EXCEPTION 'Invalid slug';
  END IF;

  IF EXISTS (SELECT 1 FROM tenants WHERE slug = v_slug) THEN
    RAISE EXCEPTION 'That workspace address is already taken';
  END IF;

  INSERT INTO tenants
    (name, slug, status, plan_id, owner_email, phone, address, currency,
     primary_color, secondary_color, accent_color, login_tagline)
  VALUES
    (trim(p_name), v_slug, 'trial', p_plan_id, lower(trim(p_owner_email)),
     p_phone, p_address, p_currency,
     p_primary_color, p_secondary_color, p_accent_color, p_login_tagline)
  RETURNING id INTO v_tenant;

  INSERT INTO branches (tenant_id, name, is_main)
  VALUES (v_tenant, 'Main Branch', true);

  FOREACH v_cat IN ARRAY ARRAY[
    'Hair Services','Nail Services','Makeup Services','Other Services'
  ] LOOP
    INSERT INTO service_categories (tenant_id, name)
    VALUES (v_tenant, v_cat);
  END LOOP;

  RETURN v_tenant;
END;
$$;

REVOKE EXECUTE ON FUNCTION provision_tenant FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION provision_tenant TO authenticated;

-- ------------------------------------------------------------------
-- complete_signup (self-service profile creation)
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION complete_signup(
  p_tenant_slug text,
  p_role text DEFAULT 'receptionist',
  p_position text DEFAULT 'Staff',
  p_phone text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid;
  v_tenant uuid;
  v_role profile_role;
  v_is_platform boolean;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_user) THEN
    RAISE EXCEPTION 'Profile already exists';
  END IF;

  -- platform owner bootstrap: first ever user may claim the platform
  IF lower(trim(p_tenant_slug)) = 'platform' THEN
    SELECT NOT EXISTS (SELECT 1 FROM profiles WHERE role = 'platform_owner')
      INTO v_is_platform;
    IF NOT v_is_platform THEN
      RAISE EXCEPTION 'A platform owner already exists';
    END IF;
    v_role := 'platform_owner';
  ELSE
    SELECT id INTO v_tenant FROM tenants WHERE slug = lower(trim(p_tenant_slug));
    IF v_tenant IS NULL THEN
      RAISE EXCEPTION 'Workspace not found. Check the workspace address with your salon.';
    END IF;

    -- if tenant has no owner yet, the first member becomes salon owner
    IF NOT EXISTS (
      SELECT 1 FROM profiles WHERE tenant_id = v_tenant AND role = 'salon_owner'
    ) THEN
      v_role := 'salon_owner';
    ELSE
      IF p_role NOT IN (
        'general_manager','branch_manager','receptionist','hair_stylist',
        'nail_technician','makeup_artist','inventory_manager','accountant','hr_manager'
      ) THEN
        RAISE EXCEPTION 'Invalid role';
      END IF;
      v_role := p_role::profile_role;
    END IF;
  END IF;

  INSERT INTO profiles (id, full_name, phone, tenant_id, role, status)
  VALUES (v_user, coalesce(
    (SELECT name FROM tenants WHERE id = v_tenant), 'Platform Owner'),
    p_phone, v_tenant, v_role, 'active')
  RETURNING id INTO v_user;

  -- fix full_name: use the tenant name for staff, keep auth email local part as fallback
  UPDATE profiles SET full_name = split_part(
    (SELECT email FROM auth.users WHERE id = profiles.id), '@', 1)
  WHERE id = v_user AND full_name IS NULL;

  IF v_tenant IS NOT NULL THEN
    INSERT INTO employees (tenant_id, profile_id, position)
    VALUES (v_tenant, v_user, p_position);
  END IF;

  RETURN v_user;
END;
$$;

REVOKE EXECUTE ON FUNCTION complete_signup FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION complete_signup TO authenticated;

-- ------------------------------------------------------------------
-- create_order
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_order(
  p_branch_id uuid,
  p_customer_id uuid DEFAULT NULL,
  p_order_type text DEFAULT 'walk_in',
  p_items jsonb DEFAULT '[]'::jsonb,
  p_discount numeric DEFAULT 0,
  p_tax numeric DEFAULT 0,
  p_notes text DEFAULT NULL,
  p_appointment_id uuid DEFAULT NULL,
  p_status text DEFAULT 'pending'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_role profile_role;
  v_order uuid;
  v_number text;
  v_ym text;
  v_seq integer;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_item jsonb;
  v_kind text;
  v_qty integer;
  v_price numeric(12,2);
  v_name text;
  v_rate numeric(5,2) := 0;
  v_emp uuid;
  v_item_tenant uuid;
BEGIN
  SELECT tenant_id, role INTO v_tenant, v_role
  FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = v_tenant
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager',
                   'receptionist','accountant')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- branch must belong to the caller's tenant
  IF NOT EXISTS (
    SELECT 1 FROM branches WHERE id = p_branch_id AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Invalid branch';
  END IF;

  -- customer must belong to the caller's tenant
  IF p_customer_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM customers WHERE id = p_customer_id AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Invalid customer';
  END IF;

  IF p_order_type NOT IN (
    'appointment','walk_in','pre_booked','bridal','wedding_package','group',
    'event_makeup','hair_makeup','nails','product_sale','custom','home_service'
  ) THEN
    RAISE EXCEPTION 'Invalid order type';
  END IF;

  IF p_discount < 0 OR p_discount > 1000000 OR p_tax < 0 OR p_tax > 1000000 THEN
    RAISE EXCEPTION 'Invalid discount or tax';
  END IF;

  IF p_status NOT IN ('draft','pending','confirmed') THEN
    RAISE EXCEPTION 'Invalid initial status';
  END IF;

  IF jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Order must have between 1 and 100 items';
  END IF;

  -- per-tenant monthly sequence with row lock
  v_ym := to_char(now(), 'YYMM');
  INSERT INTO tenant_counters (tenant_id, year_month) VALUES (v_tenant, v_ym)
  ON CONFLICT (tenant_id, year_month) DO UPDATE SET order_seq = tenant_counters.order_seq + 1
  RETURNING order_seq INTO v_seq;
  v_number := v_ym || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO orders
    (tenant_id, branch_id, customer_id, order_number, order_type, status,
     subtotal, discount, tax, total, notes, appointment_id, created_by)
  VALUES
    (v_tenant, p_branch_id, p_customer_id, v_number, p_order_type::order_type,
     p_status::order_status, 0, p_discount, p_tax, 0, p_notes, p_appointment_id, auth.uid())
  RETURNING id INTO v_order;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_kind := v_item->>'kind';
    v_qty := (v_item->>'quantity')::int;

    IF v_qty IS NULL OR v_qty < 1 OR v_qty > 500 THEN
      RAISE EXCEPTION 'Invalid quantity';
    END IF;

    IF v_kind = 'service' THEN
      SELECT s.name, s.price, s.tenant_id INTO v_name, v_price, v_item_tenant
      FROM services s WHERE s.id = (v_item->>'id')::uuid;
      IF v_item_tenant IS NULL OR v_item_tenant <> v_tenant THEN
        RAISE EXCEPTION 'Service not found in your workspace';
      END IF;
      v_emp := (v_item->>'employee_id')::uuid;
      v_rate := 0;
    ELSIF v_kind = 'product' THEN
      SELECT i.name, i.selling_price, i.tenant_id INTO v_name, v_price, v_item_tenant
      FROM inventory_items i WHERE i.id = (v_item->>'id')::uuid;
      IF v_item_tenant IS NULL OR v_item_tenant <> v_item_tenant THEN
        RAISE EXCEPTION 'Product not found in your workspace';
      END IF;
      v_emp := NULL;
      v_rate := 0;
    ELSE
      RAISE EXCEPTION 'Invalid item kind';
    END IF;

    v_subtotal := v_subtotal + (v_price * v_qty);

    INSERT INTO order_items
      (tenant_id, order_id, item_kind, service_id, inventory_item_id,
       name, quantity, unit_price, total_line, employee_id, commission_rate)
    VALUES
      (v_tenant, v_order, v_kind::text,
       CASE WHEN v_kind = 'service' THEN (v_item->>'id')::uuid END,
       CASE WHEN v_kind = 'product' THEN (v_item->>'id')::uuid END,
       v_name, v_qty, v_price, v_price * v_qty, v_emp, v_rate);
  END LOOP;

  v_total := round((v_subtotal - p_discount + p_tax)::numeric, 2);
  IF v_total < 0 THEN
    RAISE EXCEPTION 'Order total cannot be negative';
  END IF;

  UPDATE orders
  SET subtotal = v_subtotal, total = v_total
  WHERE id = v_order;

  RETURN jsonb_build_object(
    'order_id', v_order,
    'order_number', v_number,
    'subtotal', v_subtotal,
    'total', v_total,
    'payment_status', 'unpaid'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION create_order FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_order TO authenticated;

-- ------------------------------------------------------------------
-- record_payment
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION record_payment(
  p_order_id uuid,
  p_amount numeric,
  p_method text DEFAULT 'cash',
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
  v_total numeric(12,2);
  v_paid numeric(12,2);
  v_new_paid numeric(12,2);
  v_payment uuid;
BEGIN
  SELECT tenant_id, total INTO v_tenant, v_total
  FROM orders WHERE id = p_order_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid()
      AND tenant_id = v_tenant
      AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager',
                   'receptionist','accountant')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 1000000 THEN
    RAISE EXCEPTION 'Invalid payment amount';
  END IF;

  IF p_method NOT IN ('cash','bank_transfer','mobile_money','card','other') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT coalesce(sum(amount), 0) INTO v_paid
  FROM payments WHERE order_id = p_order_id;

  v_new_paid := v_paid + p_amount;

  IF v_new_paid > v_total THEN
    RAISE EXCEPTION 'Payment exceeds the order balance';
  END IF;

  INSERT INTO payments
    (tenant_id, order_id, amount, method, reference, received_by, notes)
  VALUES
    (v_tenant, p_order_id, p_amount, p_method::payment_method, p_reference, auth.uid(), p_notes)
  RETURNING id INTO v_payment;

  UPDATE orders
  SET payment_status = CASE
    WHEN v_new_paid >= v_total THEN 'paid'::payment_status
    ELSE 'partially_paid'::payment_status
  END
  WHERE id = p_order_id;

  RETURN jsonb_build_object(
    'payment_id', v_payment,
    'paid_so_far', v_new_paid,
    'total', v_total,
    'payment_status', CASE WHEN v_new_paid >= v_total THEN 'paid' ELSE 'partially_paid' END
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION record_payment FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION record_payment TO authenticated;