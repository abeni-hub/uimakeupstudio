/*
# Fix product tenant check in create_order

The product branch compared v_item_tenant to itself instead of the caller's
tenant, so a foreign-tenant product id would not be rejected. This migration
replaces the function with the corrected check. No data changes.
*/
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
  v_emp uuid;
  v_item_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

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

  IF NOT EXISTS (
    SELECT 1 FROM branches WHERE id = p_branch_id AND tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'Invalid branch';
  END IF;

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
    ELSIF v_kind = 'product' THEN
      SELECT i.name, i.selling_price, i.tenant_id INTO v_name, v_price, v_item_tenant
      FROM inventory_items i WHERE i.id = (v_item->>'id')::uuid;
      IF v_item_tenant IS NULL OR v_item_tenant <> v_tenant THEN
        RAISE EXCEPTION 'Product not found in your workspace';
      END IF;
      v_emp := NULL;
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
       v_name, v_qty, v_price, v_price * v_qty, v_emp, 0);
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