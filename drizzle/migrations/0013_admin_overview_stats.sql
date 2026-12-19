CREATE INDEX IF NOT EXISTS calls_started_idx ON public.calls (started_at DESC);
CREATE INDEX IF NOT EXISTS orders_created_idx ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS reservations_created_idx ON public.reservations (created_at DESC);

CREATE OR REPLACE FUNCTION public.admin_overview_stats(_from timestamptz, _to timestamptz, _tz text DEFAULT 'Australia/Sydney')
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH c AS (SELECT * FROM calls WHERE started_at >= _from AND started_at < _to),
       o AS (SELECT * FROM orders WHERE created_at >= _from AND created_at < _to),
       r AS (SELECT * FROM reservations WHERE created_at >= _from AND created_at < _to),
       days AS (
         SELECT generate_series(
           (_from AT TIME ZONE _tz)::date,
           ((_to - interval '1 second') AT TIME ZONE _tz)::date,
           interval '1 day'
         )::date AS day
       )
  SELECT jsonb_build_object(
    'calls', (SELECT jsonb_build_object(
        'total', count(*) FILTER (WHERE direction <> 'test'),
        'test', count(*) FILTER (WHERE direction = 'test'),
        'errors', count(*) FILTER (WHERE outcome = 'failed' OR error_message IS NOT NULL),
        'avg_seconds', coalesce(round(avg(extract(epoch FROM ended_at - started_at)) FILTER (WHERE ended_at IS NOT NULL AND direction <> 'test')), 0),
        'usage_seconds', coalesce(round(sum(usage_seconds)), 0)
      ) FROM c),
    'orders', (SELECT jsonb_build_object(
        'total', count(*) FILTER (WHERE source <> 'test'),
        'test', count(*) FILTER (WHERE source = 'test'),
        'value_cents', coalesce(sum(total_cents) FILTER (WHERE source <> 'test' AND status <> 'cancelled'), 0)
      ) FROM o),
    'reservations', (SELECT jsonb_build_object(
        'total', count(*) FILTER (WHERE source <> 'test'),
        'test', count(*) FILTER (WHERE source = 'test')
      ) FROM r),
    'days', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'day', d.day,
        'calls', (SELECT count(*) FROM c WHERE direction <> 'test' AND (started_at AT TIME ZONE _tz)::date = d.day),
        'orders', (SELECT count(*) FROM o WHERE source <> 'test' AND (created_at AT TIME ZONE _tz)::date = d.day)
      ) ORDER BY d.day), '[]'::jsonb) FROM days d),
    'hours', (SELECT coalesce(jsonb_agg(jsonb_build_object('hour', h, 'calls', n) ORDER BY h), '[]'::jsonb)
      FROM (SELECT extract(hour FROM started_at AT TIME ZONE _tz)::int AS h, count(*) AS n
            FROM c WHERE direction <> 'test' GROUP BY 1) x),
    'restaurants', (SELECT coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'calls', x.calls, 'orders', x.orders, 'value_cents', x.value_cents,
        'reservations', x.reservations, 'usage_seconds', x.usage_seconds, 'all_calls', x.all_calls)), '[]'::jsonb)
      FROM (
        SELECT rs.id,
          (SELECT count(*) FROM c WHERE c.restaurant_id = rs.id AND c.direction <> 'test') AS calls,
          (SELECT count(*) FROM c WHERE c.restaurant_id = rs.id) AS all_calls,
          (SELECT count(*) FROM o WHERE o.restaurant_id = rs.id AND o.source <> 'test') AS orders,
          (SELECT coalesce(sum(o.total_cents), 0) FROM o WHERE o.restaurant_id = rs.id AND o.source <> 'test' AND o.status <> 'cancelled') AS value_cents,
          (SELECT count(*) FROM r WHERE r.restaurant_id = rs.id AND r.source <> 'test') AS reservations,
          (SELECT coalesce(round(sum(c.usage_seconds)), 0) FROM c WHERE c.restaurant_id = rs.id) AS usage_seconds
        FROM restaurants rs
      ) x)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.admin_overview_stats(timestamptz, timestamptz, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overview_stats(timestamptz, timestamptz, text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_restaurant_stats()
RETURNS TABLE (
  restaurant_id uuid,
  menu_items integer,
  hours_days integer,
  last_call_at timestamptz,
  first_phone_call_at timestamptz,
  last_order_at timestamptz,
  calls_7d integer,
  orders_7d integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT rs.id,
    (SELECT count(*)::int FROM menu_items m WHERE m.restaurant_id = rs.id),
    (SELECT count(*)::int FROM opening_hours h WHERE h.restaurant_id = rs.id AND NOT h.is_closed),
    (SELECT max(c.started_at) FROM calls c WHERE c.restaurant_id = rs.id AND c.direction <> 'test'),
    (SELECT min(c.started_at) FROM calls c WHERE c.restaurant_id = rs.id AND c.direction <> 'test' AND c.access_source = 'phone'),
    (SELECT max(o.created_at) FROM orders o WHERE o.restaurant_id = rs.id AND o.source <> 'test'),
    (SELECT count(*)::int FROM calls c WHERE c.restaurant_id = rs.id AND c.direction <> 'test' AND c.started_at >= now() - interval '7 days'),
    (SELECT count(*)::int FROM orders o WHERE o.restaurant_id = rs.id AND o.source <> 'test' AND o.created_at >= now() - interval '7 days')
  FROM restaurants rs;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_restaurant_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_restaurant_stats() TO service_role;