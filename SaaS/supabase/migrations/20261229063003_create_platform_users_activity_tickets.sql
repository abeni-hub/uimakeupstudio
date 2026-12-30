/*
# Platform console: user list, activity feed, support tickets

1. Plain-English summary
- Gives the platform owner three things the super-admin console needs:
  * platform_list_users(): every staff account across all salons with the
    salon name, role and status (platform owner only).
  * platform_recent_activity(): the latest privileged actions from the audit
    trail across all salons, with actor and salon names (platform owner only).
  * support_tickets: a real support ticket system — salon staff can open a
    ticket for their salon, the platform owner sees every ticket and moves it
    through open → in progress → resolved.

2. New tables
- support_tickets: id, tenant_id (nullable, null = platform-level ticket),
  subject, message, status ('open'|'in_progress'|'resolved'), priority
  ('low'|'normal'|'high'), created_by, created_at, updated_at.

3. Security
- RLS on support_tickets: platform owner reads/writes all; salon staff read
  and open tickets for their own salon only; only the platform owner changes
  ticket status.
- platform_list_users and platform_recent_activity are SECURITY DEFINER,
  verify is_platform_owner() inside, EXECUTE revoked from PUBLIC/anon.

4. Important notes
- Existing platform functions and policies are unchanged.
*/

DO $$ BEGIN
  CREATE TYPE support_ticket_status AS ENUM ('open','in_progress','resolved');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE support_ticket_priority AS ENUM ('low','normal','high');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES tenants(id) ON DELETE CASCADE,
  subject text NOT NULL,
  message text NOT NULL,
  status support_ticket_status NOT NULL DEFAULT 'open',
  priority support_ticket_priority NOT NULL DEFAULT 'normal',
  created_by uuid REFERENCES profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON support_tickets TO authenticated, service_role;

DROP POLICY IF EXISTS "st_read" ON support_tickets;
CREATE POLICY "st_read" ON support_tickets FOR SELECT
TO authenticated
USING (is_platform_owner() OR tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "st_insert" ON support_tickets;
CREATE POLICY "st_insert" ON support_tickets FOR INSERT
TO authenticated
WITH CHECK (is_platform_owner() OR tenant_id = current_tenant_id());

DROP POLICY IF EXISTS "st_update" ON support_tickets;
CREATE POLICY "st_update" ON support_tickets FOR UPDATE
TO authenticated
USING (is_platform_owner())
WITH CHECK (is_platform_owner());

-- ------------------------------------------------------------------
-- platform user directory
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION platform_list_users()
RETURNS TABLE(
  id uuid,
  full_name text,
  phone text,
  role text,
  status text,
  tenant_id uuid,
  tenant_name text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT pr.id, pr.full_name, pr.phone, pr.role::text, pr.status::text,
         pr.tenant_id, t.name AS tenant_name, pr.created_at
  FROM profiles pr
  LEFT JOIN tenants t ON t.id = pr.tenant_id
  WHERE is_platform_owner()
  ORDER BY pr.created_at DESC;
$$;

REVOKE EXECUTE ON FUNCTION platform_list_users FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_list_users TO authenticated;

-- ------------------------------------------------------------------
-- cross-tenant activity feed
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION platform_recent_activity(p_limit integer DEFAULT 50)
RETURNS TABLE(
  id uuid,
  action text,
  entity text,
  entity_id text,
  details jsonb,
  created_at timestamptz,
  actor_name text,
  tenant_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.created_at,
         pr.full_name AS actor_name, t.name AS tenant_name
  FROM audit_logs a
  LEFT JOIN profiles pr ON pr.id = a.actor_id
  LEFT JOIN tenants t ON t.id = a.tenant_id
  WHERE is_platform_owner()
  ORDER BY a.created_at DESC
  LIMIT GREATEST(1, LEAST(p_limit, 200));
$$;

REVOKE EXECUTE ON FUNCTION platform_recent_activity FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_recent_activity TO authenticated;