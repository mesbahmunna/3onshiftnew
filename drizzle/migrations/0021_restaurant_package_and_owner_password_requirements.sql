ALTER TABLE public.restaurants
  ADD COLUMN package text NULL CHECK (package IN ('starter', 'growth', 'complete'));

COMMENT ON COLUMN public.restaurants.package IS 'Package assigned by a platform admin (service role only). NULL = not assigned yet.';

-- Backfill only where one unambiguous active plan exists; live preferred over sandbox.
UPDATE public.restaurants r
SET package = p.plan_key
FROM (
  SELECT x.restaurant_id, min(x.plan_key) AS plan_key
  FROM (
    SELECT s.restaurant_id, s.plan_key, s.environment,
           bool_or(s.environment = 'live') OVER (PARTITION BY s.restaurant_id) AS has_live
    FROM public.restaurant_subscriptions s
    WHERE s.status IN ('active', 'trialing', 'past_due')
      AND s.plan_key IN ('starter', 'growth', 'complete')
      AND s.environment IN ('live', 'sandbox')
  ) x
  WHERE x.environment = CASE WHEN x.has_live THEN 'live' ELSE 'sandbox' END
  GROUP BY x.restaurant_id
  HAVING count(DISTINCT x.plan_key) = 1
) p
WHERE r.id = p.restaurant_id AND r.package IS NULL;

CREATE OR REPLACE FUNCTION public.protect_restaurant_package()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.package IS NOT NULL THEN
        RAISE EXCEPTION 'The package is assigned by 3onShift';
      END IF;
    ELSIF NEW.package IS DISTINCT FROM OLD.package THEN
      RAISE EXCEPTION 'The package is assigned by 3onShift';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER protect_restaurant_package
  BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.protect_restaurant_package();

-- Restaurant creation is reserved for service-role admin actions.
REVOKE INSERT ON public.restaurants FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_restaurant(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_restaurant(text, text) TO service_role;

-- Server-controlled temporary password tracking.
CREATE TABLE public.owner_password_requirements (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  must_change_password boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  cleared_at timestamptz NULL
);
CREATE INDEX owner_password_requirements_created_by_idx ON public.owner_password_requirements (created_by);

REVOKE ALL ON public.owner_password_requirements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.owner_password_requirements TO authenticated;
GRANT ALL ON public.owner_password_requirements TO service_role;

ALTER TABLE public.owner_password_requirements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own password requirement"
  ON public.owner_password_requirements
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));