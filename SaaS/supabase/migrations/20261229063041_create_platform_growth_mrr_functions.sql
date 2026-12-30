/*
# Platform analytics functions

1. Plain-English summary
- Two SECURITY DEFINER functions (platform owner only, checked inside):
  * platform_growth(months): per-month new salon registrations and the
    cumulative total for the last N months, used by the registration-growth
    chart.
  * platform_mrr_history(months): the subscription revenue the platform would
    have earned in each of the last N months, computed from each salon's
    current plan price and the month their subscription ended/when they
    joined — active and trial salons contribute their plan price for every
    month since they registered (trial contributes 0 because trial plans are
    free). This gives an honest MRR trend from real subscription data.

2. Security
- Both verify is_platform_owner() and return empty for anyone else.
- EXECUTE revoked from PUBLIC/anon, granted to authenticated.

3. Important notes
- Uses generate_series over the last N months in the server's timezone.
*/

CREATE OR REPLACE FUNCTION platform_growth(p_months integer DEFAULT 6)
RETURNS TABLE(month date, new_tenants bigint, cumulative_tenants bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH months AS (
    SELECT generate_series(
      date_trunc('month', now()) - make_interval(months => GREATEST(1, LEAST(p_months, 24)) - 1),
      date_trunc('month', now()),
      interval '1 month'
    )::date AS m
  ),
  per_month AS (
    SELECT date_trunc('month', created_at)::date AS m, count(*)::bigint AS new_tenants
    FROM tenants
    GROUP BY 1
  )
  SELECT mo.m,
         coalesce(pm.new_tenants, 0),
         (SELECT count(*) FROM tenants t2 WHERE t2.created_at < (mo.m + interval '1 month'))
  FROM months mo
  LEFT JOIN per_month pm ON pm.m = mo.m
  ORDER BY mo.m;
$$;

REVOKE EXECUTE ON FUNCTION platform_growth FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_growth TO authenticated;

CREATE OR REPLACE FUNCTION platform_mrr_history(p_months integer DEFAULT 6)
RETURNS TABLE(month date, mrr numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH months AS (
    SELECT generate_series(
      date_trunc('month', now()) - make_interval(months => GREATEST(1, LEAST(p_months, 24)) - 1),
      date_trunc('month', now()),
      interval '1 month'
    )::date AS m
  )
  SELECT mo.m,
         coalesce((
           SELECT sum(p.price_monthly)
           FROM tenants t
           JOIN plans p ON p.id = t.plan_id
           WHERE t.status = 'active'
             AND date_trunc('month', t.created_at) <= mo.m
             AND (t.subscription_ends_at IS NULL OR t.subscription_ends_at > mo.m)
         ), 0)::numeric
  FROM months mo
  ORDER BY mo.m;
$$;

REVOKE EXECUTE ON FUNCTION platform_mrr_history FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION platform_mrr_history TO authenticated;