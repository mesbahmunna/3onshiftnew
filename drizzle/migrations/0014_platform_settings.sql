CREATE TABLE public.platform_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  banner_enabled boolean NOT NULL DEFAULT false,
  banner_message text NOT NULL DEFAULT '' CHECK (char_length(banner_message) <= 300),
  default_greeting text CHECK (default_greeting IS NULL OR char_length(default_greeting) <= 500),
  default_pickup_preparation_minutes integer CHECK (default_pickup_preparation_minutes IS NULL OR default_pickup_preparation_minutes BETWEEN 0 AND 240),
  default_reservation_max_party_size integer CHECK (default_reservation_max_party_size IS NULL OR default_reservation_max_party_size BETWEEN 1 AND 100),
  default_reservation_capacity integer CHECK (default_reservation_capacity IS NULL OR default_reservation_capacity BETWEEN 1 AND 1000),
  default_reservation_slot_minutes integer CHECK (default_reservation_slot_minutes IS NULL OR default_reservation_slot_minutes BETWEEN 15 AND 360),
  connection_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO public.platform_settings (id) VALUES (true);

CREATE OR REPLACE FUNCTION public.apply_platform_defaults()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE s public.platform_settings;
BEGIN
  SELECT * INTO s FROM public.platform_settings WHERE id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF s.default_greeting IS NOT NULL AND trim(s.default_greeting) <> '' THEN
    NEW.greeting := replace(s.default_greeting, '{name}', NEW.name);
  END IF;
  IF s.default_pickup_preparation_minutes IS NOT NULL THEN
    NEW.pickup_preparation_minutes := s.default_pickup_preparation_minutes;
  END IF;
  IF s.default_reservation_max_party_size IS NOT NULL THEN
    NEW.reservation_max_party_size := s.default_reservation_max_party_size;
  END IF;
  IF s.default_reservation_capacity IS NOT NULL THEN
    NEW.reservation_capacity := s.default_reservation_capacity;
  END IF;
  IF s.default_reservation_slot_minutes IS NOT NULL THEN
    NEW.reservation_slot_minutes := s.default_reservation_slot_minutes;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_platform_defaults() FROM PUBLIC, anon, authenticated;

-- Named to run before the other insert triggers, so the defaults are still validated.
CREATE TRIGGER a_apply_platform_defaults
BEFORE INSERT ON public.restaurants
FOR EACH ROW EXECUTE FUNCTION public.apply_platform_defaults();