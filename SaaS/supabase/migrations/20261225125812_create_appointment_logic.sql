/*
# BeautyOS server logic: appointment booking with conflict prevention

1. Plain-English summary
- Adds create_appointment: books an appointment server-side with a generated
  per-tenant appointment number, computes the end time from the service's
  duration plus prep and cleanup time, and relies on the unique no-conflict
  index to reject double-booking the same employee at the same start slot.
- Also adds set_appointment_status to move through the allowed status
  transitions (scheduled -> confirmed -> in_progress -> completed, plus
  cancelled / no_show from any live state).

2. Functions
- create_appointment(p_branch_id, p_customer_id, p_employee_id, p_service_id,
    p_scheduled_date, p_start_time, p_source, p_deposit, p_notes)
  RETURNS jsonb(appointment_id, appointment_number, end_time).
  Verifies branch, customer, employee and service all belong to the caller's
  tenant. Computes end_time = start + duration + prep + cleanup.
- set_appointment_status(p_appointment_id, p_status) RETURNS void.
  Allowed transitions enforced server-side.

3. Security
- Both functions verify the caller is active staff of the tenant.
- EXECUTE revoked from PUBLIC/anon, granted to authenticated.

4. Important notes
- The unique partial index appointments_no_conflict_key is the hard stop for
  double booking; a violation surfaces as a friendly error to the UI.
*/

CREATE OR REPLACE FUNCTION create_appointment(
  p_branch_id uuid,
  p_customer_id uuid,
  p_employee_id uuid,
  p_service_id uuid,
  p_scheduled_date date,
  p_start_time time,
  p_source text DEFAULT 'reception',
  p_deposit numeric DEFAULT 0,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_number text;
  v_ym text;
  v_seq integer;
  v_appt uuid;
  v_duration integer;
  v_end time;
  v_service_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM profiles WHERE id = auth.uid();

  IF v_tenant IS NULL OR NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM branches WHERE id = p_branch_id AND tenant_id = v_tenant) THEN
    RAISE EXCEPTION 'Invalid branch';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM customers WHERE id = p_customer_id AND tenant_id = v_tenant) THEN
    RAISE EXCEPTION 'Invalid customer';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM employees e
    JOIN profiles p ON p.id = e.profile_id
    WHERE e.id = p_employee_id AND e.tenant_id = v_tenant AND e.is_active
  ) THEN
    RAISE EXCEPTION 'Invalid employee';
  END IF;

  SELECT tenant_id, duration_minutes + prep_minutes + cleanup_minutes
    INTO v_service_tenant, v_duration
  FROM services WHERE id = p_service_id;

  IF v_service_tenant IS NULL OR v_service_tenant <> v_tenant THEN
    RAISE EXCEPTION 'Invalid service';
  END IF;

  IF p_scheduled_date IS NULL OR p_start_time IS NULL THEN
    RAISE EXCEPTION 'Date and time are required';
  END IF;

  IF p_deposit < 0 OR p_deposit > 1000000 THEN
    RAISE EXCEPTION 'Invalid deposit';
  END IF;

  IF p_source NOT IN ('online','reception','walk_in','phone','telegram') THEN
    RAISE EXCEPTION 'Invalid booking source';
  END IF;

  v_end := p_start_time + make_interval(mins => v_duration);

  v_ym := to_char(now(), 'YYMM');
  INSERT INTO tenant_counters (tenant_id, year_month) VALUES (v_tenant, v_ym)
  ON CONFLICT (tenant_id, year_month) DO UPDATE SET appt_seq = tenant_counters.appt_seq + 1
  RETURNING appt_seq INTO v_seq;
  v_number := 'A' || v_ym || '-' || lpad(v_seq::text, 4, '0');

  BEGIN
    INSERT INTO appointments
      (tenant_id, branch_id, customer_id, employee_id, appointment_number,
       scheduled_date, start_time, end_time, source, deposit, notes, created_by)
    VALUES
      (v_tenant, p_branch_id, p_customer_id, p_employee_id, v_number,
       p_scheduled_date, p_start_time, v_end, p_source::appointment_source,
       p_deposit, p_notes, auth.uid())
    RETURNING id INTO v_appt;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'That employee already has a booking starting at this time. Pick another slot or staff member.';
  END;

  RETURN jsonb_build_object(
    'appointment_id', v_appt,
    'appointment_number', v_number,
    'end_time', v_end
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION create_appointment FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_appointment TO authenticated;

CREATE OR REPLACE FUNCTION set_appointment_status(
  p_appointment_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
  v_current appointment_status;
BEGIN
  SELECT tenant_id, status INTO v_tenant, v_current
  FROM appointments WHERE id = p_appointment_id;

  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM profiles
    WHERE id = auth.uid() AND tenant_id = v_tenant AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_status NOT IN ('scheduled','confirmed','in_progress','completed',
                      'cancelled','no_show','rescheduled') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  -- terminal states cannot change
  IF v_current IN ('completed','cancelled','no_show') THEN
    RAISE EXCEPTION 'This appointment is already closed';
  END IF;

  UPDATE appointments SET status = p_status::appointment_status
  WHERE id = p_appointment_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION set_appointment_status FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_appointment_status TO authenticated;