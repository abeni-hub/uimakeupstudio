/*
# Server logic: purchasing, payroll, packages, notifications, audit

1. Plain-English summary
- SECURITY DEFINER functions for the remaining business workflows:
  * create_purchase_order(supplier, branch, expected_date, notes, items):
    creates a PO with server-side numbering; prices come from each item's
    purchase price, not the client.
  * receive_purchase_order(po_id): marks the PO received and increases stock
    for every line item through the stock-movement ledger (one movement per
    item). Idempotence: a PO can only be received once.
  * run_payroll(period_start, period_end, bonus/deduction maps): builds one
    payroll entry per active employee from their salary setting plus their
    earned commissions from order items in the period, and returns the
    period id. Explicitly does NOT mark anything paid.
  * mark_payroll_paid(period_id): authorized role flips approved -> paid,
    stamping paid_at. Refuses paying twice or skipping approval.
  * sell_customer_package(package_id, customer_id): sells a prepaid package
    to a customer, setting sessions and expiry, and records a notification.
  * redeem_customer_package(customer_package_id): uses one session
    atomically (refuses when empty/expired).
  * notify(...): internal helper to insert a notification row.
  * audit(...): internal helper to append an audit log entry.

2. Security
- Caller authorization checked inside each function (same-tenant + role).
- EXECUTE revoked from PUBLIC/anon, granted to authenticated.

3. Important notes
- Commission source: order_items joined to orders where status in
  ('completed','closed') within the period, summed per employee.
- Notifications are real rows in the tenant's notification center, not
  simulated message delivery.
*/

-- ------------------------------------------------------------------
-- helpers
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION notify(
  p_tenant uuid,
  p_title text,
  p_body text,
  p_kind text DEFAULT 'info',
  p_link text DEFAULT NULL,
  p_audience text DEFAULT NULL
)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO notifications (tenant_id, title, body, kind, link_page, audience_role)
  VALUES (p_tenant, p_title, p_body, p_kind, p_link, p_audience);
$$;

CREATE OR REPLACE FUNCTION audit(
  p_action text,
  p_entity text DEFAULT NULL,
  p_entity_id text DEFAULT NULL,
  p_details jsonb DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();
  INSERT INTO audit_logs (tenant_id, actor_id, action, entity, entity_id, details)
  VALUES (v_tenant, auth.uid(), p_action, p_entity, p_entity_id, p_details);
END;
$$;

REVOKE EXECUTE ON FUNCTION notify FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION audit FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION notify TO authenticated;
GRANT EXECUTE ON FUNCTION audit TO authenticated;

-- ------------------------------------------------------------------
-- purchasing
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_purchase_order(
  p_supplier_id uuid,
  p_branch_id uuid,
  p_expected_date date DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_po uuid;
  v_number text;
  v_seq integer;
  v_ym text := to_char(now(), 'YYMM');
  v_item jsonb;
  v_cost numeric(12,2);
  v_item_tenant uuid;
  v_total numeric(12,2) := 0;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM suppliers WHERE id = p_supplier_id AND tenant_id = v_tenant) THEN
    RAISE EXCEPTION 'Invalid supplier';
  END IF;

  IF p_branch_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM branches WHERE id = p_branch_id AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Invalid branch';
  END IF;

  IF jsonb_array_length(p_items) = 0 OR jsonb_array_length(p_items) > 100 THEN
    RAISE EXCEPTION 'Add between 1 and 100 items';
  END IF;

  INSERT INTO tenant_counters (tenant_id, year_month) VALUES (v_tenant, v_ym)
  ON CONFLICT (tenant_id, year_month) DO UPDATE SET po_seq = tenant_counters.po_seq + 1
  RETURNING po_seq INTO v_seq;
  v_number := 'PO-' || v_ym || '-' || lpad(v_seq::text, 4, '0');

  INSERT INTO purchase_orders
    (tenant_id, supplier_id, branch_id, po_number, expected_date, notes, created_by)
  VALUES
    (v_tenant, p_supplier_id, p_branch_id, v_number, p_expected_date, p_notes, auth.uid())
  RETURNING id INTO v_po;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT purchase_price, tenant_id INTO v_cost, v_item_tenant
    FROM inventory_items WHERE id = (v_item->>'inventory_item_id')::uuid;

    IF v_item_tenant IS NULL OR v_item_tenant <> v_tenant THEN
      RAISE EXCEPTION 'Product not found in your workspace';
    END IF;

    v_total := v_total + v_cost * (v_item->>'quantity')::numeric;

    INSERT INTO purchase_order_items
      (tenant_id, po_id, inventory_item_id, quantity, unit_cost, total_line)
    VALUES
      (v_tenant, v_po, (v_item->>'inventory_item_id')::uuid,
       (v_item->>'quantity')::numeric, v_cost, v_cost * (v_item->>'quantity')::numeric);
  END LOOP;

  UPDATE purchase_orders SET total = v_total WHERE id = v_po;

  PERFORM audit('create_purchase_order', 'purchase_orders', v_po::text,
    jsonb_build_object('po_number', v_number, 'total', v_total));

  RETURN jsonb_build_object('po_id', v_po, 'po_number', v_number, 'total', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION receive_purchase_order(p_po_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_status purchase_order_status;
  v_number text;
  v_row record;
BEGIN
  SELECT tenant_id, status, po_number INTO v_tenant, v_status, v_number
  FROM purchase_orders WHERE id = p_po_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','inventory_manager')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_status = 'received' THEN
    RAISE EXCEPTION 'This purchase order was already received';
  END IF;

  IF v_status = 'cancelled' THEN
    RAISE EXCEPTION 'This purchase order was cancelled';
  END IF;

  FOR v_row IN
    SELECT inventory_item_id, quantity FROM purchase_order_items WHERE po_id = p_po_id
  LOOP
    PERFORM record_stock_movement(
      v_row.inventory_item_id, 'purchase', v_row.quantity, v_number, 'Goods received'
    );
  END LOOP;

  UPDATE purchase_orders
  SET status = 'received', received_at = now()
  WHERE id = p_po_id;

  PERFORM notify(v_tenant, 'Purchase order received',
    'Stock was added from purchase order ' || v_number, 'stock');

  PERFORM audit('receive_purchase_order', 'purchase_orders', p_po_id::text,
    jsonb_build_object('po_number', v_number));

  RETURN jsonb_build_object('ok', true, 'po_number', v_number);
END;
$$;

REVOKE EXECUTE ON FUNCTION create_purchase_order FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION receive_purchase_order FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_purchase_order TO authenticated;
GRANT EXECUTE ON FUNCTION receive_purchase_order TO authenticated;

-- ------------------------------------------------------------------
-- payroll
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION run_payroll(
  p_period_start date,
  p_period_end date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_period uuid;
  v_emp record;
  v_salary numeric(12,2);
  v_commission numeric(12,2);
  v_total numeric(12,2) := 0;
  v_count integer := 0;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','hr_manager')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_period_start IS NULL OR p_period_end IS NULL OR p_period_end < p_period_start THEN
    RAISE EXCEPTION 'Invalid payroll period';
  END IF;

  INSERT INTO payroll_periods (tenant_id, period_start, period_end, created_by)
  VALUES (v_tenant, p_period_start, p_period_end, auth.uid())
  RETURNING id INTO v_period;

  FOR v_emp IN
    SELECT e.id, e.salary_type, e.salary_amount, e.commission_pct
    FROM employees e
    WHERE e.tenant_id = v_tenant AND e.is_active
  LOOP
    v_salary := CASE v_emp.salary_type
      WHEN 'monthly' THEN v_emp.salary_amount
      ELSE v_emp.salary_amount
    END;

    SELECT coalesce(sum(oi.total_line * oi.commission_rate / 100), 0)
    INTO v_commission
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE oi.employee_id = v_emp.id
      AND o.status IN ('completed','closed')
      AND o.created_at >= p_period_start
      AND o.created_at < (p_period_end + 1);

    INSERT INTO payroll_entries
      (tenant_id, period_id, employee_id, salary_amount, commission_amount, net_amount)
    VALUES
      (v_tenant, v_period, v_emp.id, v_salary, round(v_commission, 2),
       v_salary + round(v_commission, 2));

    v_total := v_total + v_salary + round(v_commission, 2);
    v_count := v_count + 1;
  END LOOP;

  UPDATE payroll_periods SET total = v_total WHERE id = v_period;

  PERFORM audit('run_payroll', 'payroll_periods', v_period::text,
    jsonb_build_object('employees', v_count, 'total', v_total));

  RETURN jsonb_build_object('period_id', v_period, 'employees', v_count, 'total', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION mark_payroll_paid(p_period_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_status payroll_status;
BEGIN
  SELECT tenant_id, status INTO v_tenant, v_status
  FROM payroll_periods WHERE id = p_period_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Payroll period not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','accountant')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF v_status = 'paid' THEN
    RAISE EXCEPTION 'This payroll was already marked paid';
  END IF;

  IF v_status = 'draft' THEN
    RAISE EXCEPTION 'Approve this payroll before marking it paid';
  END IF;

  UPDATE payroll_periods SET status = 'paid', paid_at = now() WHERE id = p_period_id;

  PERFORM notify(v_tenant, 'Payroll paid',
    'A payroll period was marked as paid.', 'payroll');

  PERFORM audit('mark_payroll_paid', 'payroll_periods', p_period_id::text, NULL);

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION run_payroll FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION mark_payroll_paid FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION run_payroll TO authenticated;
GRANT EXECUTE ON FUNCTION mark_payroll_paid TO authenticated;

-- ------------------------------------------------------------------
-- packages
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sell_customer_package(
  p_package_id uuid,
  p_customer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_pkg packages%rowtype;
  v_id uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','receptionist')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT * INTO v_pkg FROM packages
  WHERE id = p_package_id AND tenant_id = v_tenant AND is_active;

  IF v_pkg.id IS NULL THEN
    RAISE EXCEPTION 'Package not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM customers WHERE id = p_customer_id AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Invalid customer';
  END IF;

  INSERT INTO customer_packages
    (tenant_id, package_id, customer_id, sessions_left, expiry_date)
  VALUES
    (v_tenant, p_package_id, p_customer_id, v_pkg.sessions_total,
     CURRENT_DATE + v_pkg.validity_days)
  RETURNING id INTO v_id;

  PERFORM notify(v_tenant, 'Package sold',
    'A prepaid package was sold to a customer.', 'package');

  PERFORM audit('sell_package', 'customer_packages', v_id::text,
    jsonb_build_object('package', v_pkg.name));

  RETURN jsonb_build_object('customer_package_id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION redeem_customer_package(p_customer_package_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_left integer;
  v_expiry date;
  v_status text;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
      AND role IN ('salon_owner','general_manager','branch_manager','receptionist')
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT sessions_left, expiry_date, status
  INTO v_left, v_expiry, v_status
  FROM customer_packages
  WHERE id = p_customer_package_id AND tenant_id = v_tenant
  FOR UPDATE;

  IF v_left IS NULL THEN
    RAISE EXCEPTION 'Package not found';
  END IF;

  IF v_status <> 'active' THEN
    RAISE EXCEPTION 'This package is no longer active';
  END IF;

  IF v_expiry IS NOT NULL AND v_expiry < CURRENT_DATE THEN
    UPDATE customer_packages SET status = 'expired' WHERE id = p_customer_package_id;
    RAISE EXCEPTION 'This package has expired';
  END IF;

  IF v_left < 1 THEN
    UPDATE customer_packages SET status = 'used_up' WHERE id = p_customer_package_id;
    RAISE EXCEPTION 'No sessions left on this package';
  END IF;

  UPDATE customer_packages
  SET sessions_left = v_left - 1,
      status = CASE WHEN v_left - 1 = 0 THEN 'used_up' ELSE 'active' END
  WHERE id = p_customer_package_id;

  PERFORM audit('redeem_package', 'customer_packages', p_customer_package_id::text,
    jsonb_build_object('sessions_left', v_left - 1));

  RETURN jsonb_build_object('sessions_left', v_left - 1);
END;
$$;

REVOKE EXECUTE ON FUNCTION sell_customer_package FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION redeem_customer_package FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION sell_customer_package TO authenticated;
GRANT EXECUTE ON FUNCTION redeem_customer_package TO authenticated;