/*
# Seed subscription plans + demo salon with realistic data

Same plan as the previous attempt (which failed on a date/day-of-month type
mismatch; now uses EXTRACT(DAY ...) for the seeded order dates). Seeds plans,
two demo tenants, branches, categories, services, inventory, customers,
orders with payments, and expenses. Idempotent: safe to re-run.
*/
INSERT INTO plans (code, name, price_monthly, currency, max_branches, max_staff,
                   max_storage_mb, max_services, enabled_modules)
VALUES
  ('trial',        'Trial',        0,     'USD', 1, 3,   512,  15,  '["dashboard","appointments","orders","customers"]'::jsonb),
  ('basic',        'Basic',        2900,  'USD', 1, 8,   1024, 50,  '["dashboard","appointments","orders","customers","services","inventory"]'::jsonb),
  ('professional', 'Professional', 5900,  'USD', 3, 25,  5120, 200,  '["dashboard","appointments","orders","customers","services","inventory","finance","reports"]'::jsonb),
  ('enterprise',   'Enterprise',   12900, 'USD', 10, 100, 20480, 1000, '["dashboard","appointments","orders","customers","services","inventory","finance","reports","payroll","api"]'::jsonb)
ON CONFLICT (code) DO NOTHING;

INSERT INTO tenants
  (id, name, slug, status, plan_id, owner_email, phone, address, currency,
   primary_color, secondary_color, accent_color, login_tagline, trial_ends_at)
SELECT
  '11111111-1111-1111-1111-111111111111'::uuid,
  'U & I Make Up Studio', 'uandimakeup', 'active',
  (SELECT id FROM plans WHERE code = 'professional'),
  'owner@uandimakeup.com', '+234 802 345 6789',
  '12 Adeola Odeku Street, Victoria Island, Lagos', 'NGN',
  '#9D174D', '#831843', '#D97706',
  'Where every face tells a story',
  now() + interval '30 days'
WHERE NOT EXISTS (SELECT 1 FROM tenants WHERE slug = 'uandimakeup');

INSERT INTO tenants
  (id, name, slug, status, plan_id, owner_email, phone, address, currency,
   primary_color, secondary_color, accent_color, login_tagline, trial_ends_at)
SELECT
  '22222222-2222-2222-2222-222222222222'::uuid,
  'Lumière Hair & Nails', 'lumieresalon', 'trial',
  (SELECT id FROM plans WHERE code = 'basic'),
  'hello@lumieresalon.com', '+234 803 987 6543',
  '5 Akin Adesola Street, Victoria Island, Lagos', 'NGN',
  '#0F766E', '#115E59', '#D97706',
  'Beauty, refined',
  now() + interval '14 days'
WHERE NOT EXISTS (SELECT 1 FROM tenants WHERE slug = 'lumieresalon');

INSERT INTO branches (id, tenant_id, name, address, phone, is_main)
SELECT 'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
       '11111111-1111-1111-1111-111111111111'::uuid,
       'Victoria Island (Main)', '12 Adeola Odeku Street, Victoria Island, Lagos',
       '+234 802 345 6789', true
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE id = 'aaaaaaaa-0000-0000-0000-000000000001'::uuid);

INSERT INTO branches (id, tenant_id, name, address, phone, is_main)
SELECT 'aaaaaaaa-0000-0000-0000-000000000002'::uuid,
       '11111111-1111-1111-1111-111111111111'::uuid,
       'Ikeja Studio', '24 Allen Avenue, Ikeja, Lagos', '+234 802 345 6790', false
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE id = 'aaaaaaaa-0000-0000-0000-000000000002'::uuid);

INSERT INTO branches (id, tenant_id, name, address, phone, is_main)
SELECT 'aaaaaaaa-2222-0000-0000-000000000001'::uuid,
       '22222222-2222-2222-2222-222222222222'::uuid,
       'Main Salon', '5 Akin Adesola Street, Victoria Island, Lagos',
       '+234 803 987 6543', true
WHERE NOT EXISTS (SELECT 1 FROM branches WHERE id = 'aaaaaaaa-2222-0000-0000-000000000001'::uuid);

INSERT INTO service_categories (id, tenant_id, name, sort_order)
VALUES
  ('bbbbbbbb-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Makeup Services', 1),
  ('bbbbbbbb-0000-0000-0000-000000000002'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Hair Services', 2),
  ('bbbbbbbb-0000-0000-0000-000000000003'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Nail Services', 3)
ON CONFLICT DO NOTHING;

INSERT INTO services (id, tenant_id, category_id, name, description, price, duration_minutes, prep_minutes, cleanup_minutes, required_skill)
VALUES
  ('cccccccc-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'Natural Makeup', 'Soft, everyday look', 25000, 45, 10, 10, 'makeup'),
  ('cccccccc-0000-0000-0000-000000000002'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'Glamorous Makeup', 'Full glam with lashes', 45000, 75, 15, 15, 'makeup'),
  ('cccccccc-0000-0000-0000-000000000003'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'Bridal Makeup', 'Complete bridal look with trial', 120000, 120, 30, 30, 'bridal'),
  ('cccccccc-0000-0000-0000-000000000004'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000001'::uuid, 'Event Makeup', 'Owambe and party looks', 35000, 60, 10, 15, 'makeup'),
  ('cccccccc-0000-0000-0000-000000000005'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'Hair Styling', 'Blowout, curls or updo', 20000, 60, 5, 10, 'styling'),
  ('cccccccc-0000-0000-0000-000000000006'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000002'::uuid, 'Hair Treatment', 'Deep conditioning and steam', 30000, 90, 5, 10, 'treatment'),
  ('cccccccc-0000-0000-0000-000000000007'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000003'::uuid, 'Manicure', 'Classic manicure with polish', 15000, 45, 5, 5, 'nails'),
  ('cccccccc-0000-0000-0000-000000000008'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'bbbbbbbb-0000-0000-0000-000000000003'::uuid, 'Nail Extensions', 'Acrylic or gel extensions', 40000, 105, 5, 15, 'nails')
ON CONFLICT DO NOTHING;

INSERT INTO services (id, tenant_id, category_id, name, description, price, duration_minutes, prep_minutes, cleanup_minutes, required_skill)
VALUES
  ('cccccccc-2222-0000-0000-000000000001'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, NULL, 'Signature Blowout', 'Wash and blow-dry', 18000, 50, 5, 10, 'styling'),
  ('cccccccc-2222-0000-0000-000000000002'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, NULL, 'Silk Press', 'Heat-pressed natural hair', 28000, 90, 10, 10, 'styling'),
  ('cccccccc-2222-0000-0000-000000000003'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, NULL, 'Gel Manicure', 'Long-lasting gel polish', 22000, 60, 5, 5, 'nails'),
  ('cccccccc-2222-0000-0000-000000000004'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, NULL, 'Luxury Pedicure', 'Soak, scrub and polish', 30000, 75, 5, 10, 'nails')
ON CONFLICT DO NOTHING;

INSERT INTO inventory_items (id, tenant_id, branch_id, name, sku, category, unit, purchase_price, selling_price, stock_quantity, min_stock_level)
VALUES
  ('dddddddd-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'Foundation - Deep Tan', 'MU-FDN-001', 'Makeup', 'pcs', 6500, 12000, 24, 6),
  ('dddddddd-0000-0000-0000-000000000002'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'Setting Spray', 'MU-SPR-002', 'Makeup', 'pcs', 4200, 8500, 9, 5),
  ('dddddddd-0000-0000-0000-000000000003'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'False Lashes - Dramatic', 'MU-LSH-003', 'Makeup', 'pcs', 1200, 3500, 48, 10),
  ('dddddddd-0000-0000-0000-000000000004'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'Hair Dye - Jet Black', 'HR-DYE-001', 'Hair', 'pcs', 3800, 7500, 4, 6),
  ('dddddddd-0000-0000-0000-000000000005'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'Nail Polish - Rouge', 'NL-POL-001', 'Nails', 'pcs', 900, 2500, 30, 8),
  ('dddddddd-0000-0000-0000-000000000006'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'aaaaaaaa-0000-0000-0000-000000000001'::uuid, 'Cotton Pads (100pk)', 'CN-SUP-001', 'Consumables', 'pack', 500, 0, 60, 15)
ON CONFLICT DO NOTHING;

INSERT INTO customers (id, tenant_id, full_name, phone, email, birthday, gender, loyalty_points, notes)
VALUES
  ('eeeeeeee-0000-0000-0000-000000000001'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Amara Okafor', '+234 801 111 0001', 'amara@example.com', '1994-03-12', 'female', 120, 'Prefers matte finishes'),
  ('eeeeeeee-0000-0000-0000-000000000002'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Chidinma Eze', '+234 801 111 0002', 'chidinma@example.com', '1990-07-25', 'female', 340, 'Bridal trial done, wedding in December'),
  ('eeeeeeee-0000-0000-0000-000000000003'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Fatima Bello', '+234 801 111 0003', 'fatima@example.com', '1996-11-03', 'female', 60, 'Sensitive skin - patch test first'),
  ('eeeeeeee-0000-0000-0000-000000000004'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Temi Johnson', '+234 801 111 0004', 'temi@example.com', '1992-01-18', 'female', 210, NULL),
  ('eeeeeeee-0000-0000-0000-000000000005'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Zainab Yusuf', '+234 801 111 0005', 'zainab@example.com', '1988-05-09', 'female', 15, NULL),
  ('eeeeeeee-0000-0000-0000-000000000006'::uuid, '11111111-1111-1111-1111-111111111111'::uuid, 'Ngozi Adeyemi', '+234 801 111 0006', 'ngozi@example.com', '1995-09-30', 'female', 480, 'VIP - books monthly')
ON CONFLICT DO NOTHING;

INSERT INTO customers (id, tenant_id, full_name, phone, email, gender)
VALUES
  ('eeeeeeee-2222-0000-0000-000000000001'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Halima Sani', '+234 802 222 0001', 'halima@example.com', 'female'),
  ('eeeeeeee-2222-0000-0000-000000000002'::uuid, '22222222-2222-2222-2222-222222222222'::uuid, 'Grace Obi', '+234 802 222 0002', 'grace@example.com', 'female')
ON CONFLICT DO NOTHING;

DO $$
DECLARE
  v_t uuid := '11111111-1111-1111-1111-111111111111'::uuid;
  v_b1 uuid := 'aaaaaaaa-0000-0000-0000-000000000001'::uuid;
  v_b2 uuid := 'aaaaaaaa-0000-0000-0000-000000000002'::uuid;
  v_ym text := to_char(now(), 'YYMM');
  v_o uuid;
  v_i bigint;
  v_day int;
  v_amt numeric;
  v_paid numeric;
  v_svc services%rowtype;
  v_cust uuid;
  v_type order_type;
  v_orderno text;
  v_cnt int := 0;
  v_today date := CURRENT_DATE;
  v_dom int := EXTRACT(DAY FROM CURRENT_DATE)::int;
BEGIN
  IF EXISTS (SELECT 1 FROM orders WHERE tenant_id = v_t) THEN
    RETURN;
  END IF;

  INSERT INTO tenant_counters (tenant_id, year_month, order_seq, appt_seq)
  VALUES (v_t, v_ym, 0, 0)
  ON CONFLICT (tenant_id, year_month) DO NOTHING;

  FOR v_i IN 1..14 LOOP
    v_cnt := v_cnt + 1;
    v_day := GREATEST(1, v_dom - ((v_i * 2) % v_dom));
    v_cust := (ARRAY[
      'eeeeeeee-0000-0000-0000-000000000001'::uuid,
      'eeeeeeee-0000-0000-0000-000000000002'::uuid,
      'eeeeeeee-0000-0000-0000-000000000003'::uuid,
      'eeeeeeee-0000-0000-0000-000000000004'::uuid,
      'eeeeeeee-0000-0000-0000-000000000005'::uuid,
      'eeeeeeee-0000-0000-0000-000000000006'::uuid
    ])[1 + (v_i % 6)];
    v_type := (ARRAY['walk_in','walk_in','event_makeup','appointment','pre_booked','nails'])[1 + (v_i % 6)];

    SELECT * INTO v_svc FROM services
    WHERE id = (ARRAY[
      'cccccccc-0000-0000-0000-000000000001'::uuid,
      'cccccccc-0000-0000-0000-000000000002'::uuid,
      'cccccccc-0000-0000-0000-000000000004'::uuid,
      'cccccccc-0000-0000-0000-000000000005'::uuid,
      'cccccccc-0000-0000-0000-000000000007'::uuid,
      'cccccccc-0000-0000-0000-000000000008'::uuid
    ])[1 + (v_i % 6)];

    v_orderno := v_ym || '-' || lpad(v_cnt::text, 4, '0');
    v_amt := v_svc.price;

    INSERT INTO orders (tenant_id, branch_id, customer_id, order_number,
      order_type, status, payment_status, subtotal, discount, tax, total,
      created_at, updated_at)
    VALUES (v_t, CASE WHEN v_i % 3 = 0 THEN v_b2 ELSE v_b1 END, v_cust, v_orderno,
      v_type, 'completed', 'unpaid', v_amt, 0, 0, v_amt,
      make_date(EXTRACT(YEAR FROM v_today)::int, EXTRACT(MONTH FROM v_today)::int, v_day)::timestamptz + interval '10 hours',
      make_date(EXTRACT(YEAR FROM v_today)::int, EXTRACT(MONTH FROM v_today)::int, v_day)::timestamptz + interval '10 hours')
    RETURNING id INTO v_o;

    INSERT INTO order_items (tenant_id, order_id, item_kind, service_id, name, quantity, unit_price, total_line)
    VALUES (v_t, v_o, 'service', v_svc.id, v_svc.name, 1, v_svc.price, v_svc.price);

    IF v_i % 7 = 0 THEN
      v_paid := 0;
    ELSIF v_i % 5 = 0 THEN
      v_paid := round(v_amt * 0.4, 2);
      INSERT INTO payments (tenant_id, order_id, amount, method, received_at)
      VALUES (v_t, v_o, v_paid, 'mobile_money',
              make_date(EXTRACT(YEAR FROM v_today)::int, EXTRACT(MONTH FROM v_today)::int, v_day)::timestamptz + interval '13 hours');
      UPDATE orders SET payment_status = 'partially_paid' WHERE id = v_o;
    ELSE
      v_paid := v_amt;
      INSERT INTO payments (tenant_id, order_id, amount, method, received_at)
      VALUES (v_t, v_o, v_paid,
              (ARRAY['cash','card','bank_transfer','mobile_money'])[1 + (v_i % 4)]::payment_method,
              make_date(EXTRACT(YEAR FROM v_today)::int, EXTRACT(MONTH FROM v_today)::int, v_day)::timestamptz + interval '13 hours');
      UPDATE orders SET payment_status = 'paid' WHERE id = v_o;
    END IF;
  END LOOP;

  UPDATE tenant_counters SET order_seq = v_cnt
  WHERE tenant_id = v_t AND year_month = v_ym;

  INSERT INTO expenses (tenant_id, branch_id, category, description, amount, expense_date)
  VALUES
    (v_t, v_b1, 'rent', 'Studio rent - monthly', 350000, v_today - 10),
    (v_t, v_b1, 'power', 'Generator fuel', 18000, v_today - 5),
    (v_t, v_b2, 'internet', 'Wifi subscription', 15000, v_today - 3),
    (v_t, v_b1, 'supplies', 'Disposable brushes and sponges', 9500, v_today - 2),
    (v_t, v_b1, 'cleaning', 'Deep cleaning service', 25000, v_today - 1);
END $$;

DO $$
DECLARE
  v_t uuid := '22222222-2222-2222-2222-222222222222'::uuid;
  v_b uuid := 'aaaaaaaa-2222-0000-0000-000000000001'::uuid;
  v_ym text := to_char(now(), 'YYMM');
  v_o uuid;
BEGIN
  IF EXISTS (SELECT 1 FROM orders WHERE tenant_id = v_t) THEN
    RETURN;
  END IF;

  INSERT INTO tenant_counters (tenant_id, year_month, order_seq, appt_seq)
  VALUES (v_t, v_ym, 2, 0)
  ON CONFLICT (tenant_id, year_month) DO NOTHING;

  INSERT INTO orders (tenant_id, branch_id, customer_id, order_number,
    order_type, status, payment_status, subtotal, total, created_at)
  VALUES (v_t, v_b, 'eeeeeeee-2222-0000-0000-000000000001'::uuid, v_ym || '-0001',
    'walk_in', 'completed', 'paid', 18000, 18000, now() - interval '2 days')
  RETURNING id INTO v_o;
  INSERT INTO order_items (tenant_id, order_id, item_kind, service_id, name, quantity, unit_price, total_line)
  VALUES (v_t, v_o, 'service', 'cccccccc-2222-0000-0000-000000000001'::uuid, 'Signature Blowout', 1, 18000, 18000);
  INSERT INTO payments (tenant_id, order_id, amount, method)
  VALUES (v_t, v_o, 18000, 'cash');

  INSERT INTO orders (tenant_id, branch_id, customer_id, order_number,
    order_type, status, payment_status, subtotal, total, created_at)
  VALUES (v_t, v_b, 'eeeeeeee-2222-0000-0000-000000000002'::uuid, v_ym || '-0002',
    'walk_in', 'completed', 'partially_paid', 52000, 52000, now() - interval '1 day');
END $$;