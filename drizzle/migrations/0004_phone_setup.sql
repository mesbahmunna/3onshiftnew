CREATE TABLE public.phone_setups (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  number_choice text CHECK (number_choice IN ('keep','new')),
  legal_name text NOT NULL DEFAULT '',
  business_number text NOT NULL DEFAULT '',
  business_address text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  representative_name text NOT NULL DEFAULT '',
  representative_email text NOT NULL DEFAULT '',
  check_status text NOT NULL DEFAULT 'not_started' CHECK (check_status IN ('not_started','details_needed','submitted','under_review','approved','changes_needed','rejected')),
  check_message text NOT NULL DEFAULT '',
  submitted_at timestamptz,
  existing_number text NOT NULL DEFAULT '',
  carrier text NOT NULL DEFAULT '',
  service_type text NOT NULL DEFAULT '',
  forwarding_mode text NOT NULL DEFAULT '',
  costs_accepted_at timestamptz,
  ai_number_tested_at timestamptz,
  forwarding_confirmed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.phone_setups TO authenticated;
GRANT ALL ON public.phone_setups TO service_role;
ALTER TABLE public.phone_setups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can view their phone setup" ON public.phone_setups FOR SELECT TO authenticated
  USING (restaurant_id IN (SELECT public.user_restaurant_ids()));

CREATE TABLE public.phone_provider_records (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  bundle_sid text NOT NULL DEFAULT '',
  address_sid text NOT NULL DEFAULT '',
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.phone_provider_records TO service_role;
ALTER TABLE public.phone_provider_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.phone_number_requests (
  restaurant_id uuid PRIMARY KEY REFERENCES public.restaurants(id) ON DELETE CASCADE,
  requested_number text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','purchased','routing_failed','failed','uncertain')),
  provider_sid text,
  error_message text,
  requested_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.phone_number_requests TO service_role;
ALTER TABLE public.phone_number_requests ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.platform_admins TO service_role;
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX restaurants_phone_number_unique ON public.restaurants (phone_number) WHERE phone_number IS NOT NULL;
CREATE UNIQUE INDEX calls_provider_call_id_unique ON public.calls (provider_call_id) WHERE provider_call_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.protect_assigned_phone_number()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.phone_number IS NOT NULL OR NEW.phone_number_sid IS NOT NULL THEN
        RAISE EXCEPTION 'The AI phone number is assigned by DineLine';
      END IF;
    ELSIF NEW.phone_number IS DISTINCT FROM OLD.phone_number OR NEW.phone_number_sid IS DISTINCT FROM OLD.phone_number_sid THEN
      RAISE EXCEPTION 'The AI phone number is assigned by DineLine';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_assigned_phone_number BEFORE INSERT OR UPDATE ON public.restaurants
  FOR EACH ROW EXECUTE FUNCTION public.protect_assigned_phone_number();