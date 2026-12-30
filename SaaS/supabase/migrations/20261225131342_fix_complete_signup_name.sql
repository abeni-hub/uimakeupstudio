/*
# Fix complete_signup to accept the person's full name

Drops the old 4-argument version of complete_signup and replaces it with a
5-argument version that records the person's real full name (passed from the
signup form), falling back to the email local part. No table data changes.
*/
DROP FUNCTION IF EXISTS complete_signup(text, text, text, text);

CREATE OR REPLACE FUNCTION complete_signup(
  p_tenant_slug text,
  p_full_name text DEFAULT NULL,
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
  v_name text;
BEGIN
  v_user := auth.uid();
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Sign in required';
  END IF;

  IF EXISTS (SELECT 1 FROM profiles WHERE id = v_user) THEN
    RAISE EXCEPTION 'Profile already exists';
  END IF;

  v_name := NULLIF(trim(coalesce(p_full_name, '')), '');
  IF v_name IS NULL THEN
    v_name := split_part((SELECT email FROM auth.users WHERE id = v_user), '@', 1);
  END IF;

  IF lower(trim(p_tenant_slug)) = 'platform' THEN
    IF EXISTS (SELECT 1 FROM profiles WHERE role = 'platform_owner') THEN
      RAISE EXCEPTION 'A platform owner already exists';
    END IF;
    v_role := 'platform_owner';
    v_tenant := NULL;
  ELSE
    SELECT id INTO v_tenant FROM tenants WHERE slug = lower(trim(p_tenant_slug));
    IF v_tenant IS NULL THEN
      RAISE EXCEPTION 'Workspace not found. Check the workspace address with your salon.';
    END IF;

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
  VALUES (v_user, v_name, p_phone, v_tenant, v_role, 'active')
  RETURNING id INTO v_user;

  IF v_tenant IS NOT NULL THEN
    INSERT INTO employees (tenant_id, profile_id, position)
    VALUES (v_tenant, v_user, p_position);
  END IF;

  RETURN v_user;
END;
$$;

REVOKE EXECUTE ON FUNCTION complete_signup(text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION complete_signup(text, text, text, text, text) TO authenticated;