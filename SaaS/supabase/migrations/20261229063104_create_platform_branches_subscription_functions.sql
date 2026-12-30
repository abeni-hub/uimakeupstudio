/*
# Platform branch list + subscription renewal

1. Plain-English summary
- platform_list_branches(): every branch across all salons with the salon
  name, contact and active flag — for the super-admin Branch Management page.
- platform_set_subscription(tenant, plan, ends_at): sets a salon's plan and
  subscription end date in one action — the super-admin's "renew
  subscription" control. Passing NULL for ends_at clears the expiry.

2. Security
- Both SECURITY DEFINER, verify is_platform_owner() inside, EXECUTE revoked
  from PUBLIC/anon and granted to authenticated.
*/

CREATE OR REPLACE FUNCTION platform_list_branches()
RETURNS TABLE(
  id uuid,
  name text,
  address text,
  phone text,
  is_main boolean,
  is_active boolean,
  created_at timestamptz,
  tenant_id uuid,
  tenant_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id, b.name, b.address, b.phone, b.is_main, b.is_active, b.created_at,
         b.tenant_id, t.name AS tenant_name
  FROM branches b
  JOIN tenants t ON t.id = b.tenant_id
  WHERE is_platform_owner()
  ORDER BY t.name, b.name;
$$;

REVOKE EXECUTE ON FUNCTION platform_list_branches FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_list_branches TO authenticated;

CREATE OR REPLACE FUNCTION platform_set_subscription(
  p_tenant_id uuid,
  p_plan_id uuid,
  p_ends_at date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_platform_owner() THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_plan_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM plans WHERE id = p_plan_id) THEN
    RAISE EXCEPTION 'Plan not found';
  END IF;

  UPDATE tenants
  SET plan_id = p_plan_id,
      subscription_ends_at = p_ends_at,
      updated_at = now()
  WHERE id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Salon not found';
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION platform_set_subscription FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_set_subscription TO authenticated;