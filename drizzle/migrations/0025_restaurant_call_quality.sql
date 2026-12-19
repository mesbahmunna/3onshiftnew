ALTER TABLE public.restaurants
  ADD COLUMN call_quality text NOT NULL DEFAULT 'premium' CHECK (call_quality IN ('premium', 'economy'));

COMMENT ON COLUMN public.restaurants.call_quality IS 'Phone call model and voice tier, set by a platform admin (service role only). premium = current setup.';

CREATE OR REPLACE FUNCTION public.protect_restaurant_call_quality()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('service_role', 'postgres', 'supabase_admin') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.call_quality IS DISTINCT FROM 'premium' THEN
        RAISE EXCEPTION 'The call quality is set by 3onShift';
      END IF;
    ELSIF NEW.call_quality IS DISTINCT FROM OLD.call_quality THEN
      RAISE EXCEPTION 'The call quality is set by 3onShift';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER protect_restaurant_call_quality
  BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.protect_restaurant_call_quality();