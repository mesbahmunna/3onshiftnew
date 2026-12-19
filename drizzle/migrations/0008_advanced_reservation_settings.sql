ALTER TABLE public.restaurants
 ADD COLUMN reservation_min_party_size integer NOT NULL DEFAULT 1,
 ADD COLUMN reservation_notice_minutes integer NOT NULL DEFAULT 10,
 ADD COLUMN reservation_requires_approval boolean NOT NULL DEFAULT false,
 ADD COLUMN reservation_custom_question text NOT NULL DEFAULT '',
 ADD COLUMN reservation_question_required boolean NOT NULL DEFAULT false,
 ADD COLUMN reservation_guest_email_required boolean NOT NULL DEFAULT false,
 ADD COLUMN reservation_self_service_enabled boolean NOT NULL DEFAULT true,
 ADD COLUMN reservation_change_notice_minutes integer NOT NULL DEFAULT 60;
CREATE TABLE public.seating_areas (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
 capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 1000),
 active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.seating_areas TO authenticated;
GRANT ALL ON public.seating_areas TO service_role;
ALTER TABLE public.seating_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view seating areas" ON public.seating_areas FOR SELECT TO authenticated USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Owners manage seating areas" ON public.seating_areas FOR ALL TO authenticated USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])) WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[]));
CREATE TABLE public.reservation_special_dates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 restaurant_id uuid NOT NULL REFERENCES public.restaurants(id) ON DELETE CASCADE,
 date date NOT NULL,
 label text NOT NULL DEFAULT '',
 is_closed boolean NOT NULL DEFAULT true,
 open_time time,
 close_time time,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (restaurant_id, date),
 CHECK (is_closed OR (open_time IS NOT NULL AND close_time IS NOT NULL AND close_time > open_time))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservation_special_dates TO authenticated;
GRANT ALL ON public.reservation_special_dates TO service_role;
ALTER TABLE public.reservation_special_dates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view special dates" ON public.reservation_special_dates FOR SELECT TO authenticated USING (restaurant_id IN (SELECT public.user_restaurant_ids()));
CREATE POLICY "Owners manage special dates" ON public.reservation_special_dates FOR ALL TO authenticated USING (public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[])) WITH CHECK (public.has_restaurant_role(restaurant_id, ARRAY['owner']::public.app_role[]));
ALTER TABLE public.reservations
 ADD COLUMN customer_email text NOT NULL DEFAULT '',
 ADD COLUMN custom_answer text NOT NULL DEFAULT '',
 ADD COLUMN seating_area_id uuid REFERENCES public.seating_areas(id),
 ADD COLUMN management_token_hash text,
 ADD COLUMN management_token_expires_at timestamptz;
CREATE OR REPLACE FUNCTION public.validate_reservation_settings() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.reservation_min_party_size < 1 OR NEW.reservation_min_party_size > NEW.reservation_max_party_size THEN RAISE EXCEPTION 'Minimum party size must be between 1 and maximum party size'; END IF;
 IF NEW.reservation_notice_minutes NOT BETWEEN 0 AND 10080 OR NEW.reservation_change_notice_minutes NOT BETWEEN 0 AND 10080 THEN RAISE EXCEPTION 'Notice must be between 0 and 10080 minutes'; END IF;
 IF length(NEW.reservation_custom_question) > 300 OR (NEW.reservation_question_required AND trim(NEW.reservation_custom_question) = '') THEN RAISE EXCEPTION 'Enter a custom question before making its answer required'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_reservation_settings BEFORE INSERT OR UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION public.validate_reservation_settings();
CREATE OR REPLACE FUNCTION public.validate_advanced_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.restaurants; special public.reservation_special_dates; area public.seating_areas; local_start timestamp; total integer; area_total integer;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.restaurant_id <> OLD.restaurant_id THEN RAISE EXCEPTION 'A reservation cannot be moved to another restaurant'; END IF;
  IF NEW.status IN ('cancelled','rejected','completed') THEN RETURN NEW; END IF;
  IF NEW.reservation_start = OLD.reservation_start AND NEW.party_size = OLD.party_size AND NEW.seating_area_id IS NOT DISTINCT FROM OLD.seating_area_id AND NEW.status = OLD.status THEN RETURN NEW; END IF;
 END IF;
 SELECT * INTO r FROM public.restaurants WHERE id=NEW.restaurant_id FOR UPDATE;
 IF NOT FOUND OR NOT r.reservations_enabled THEN RAISE EXCEPTION 'Reservations are not currently enabled'; END IF;
 IF TG_OP = 'INSERT' AND NEW.source <> 'manual' AND r.reservation_requires_approval AND NEW.status = 'confirmed' THEN NEW.status := 'pending'; END IF;
 IF NEW.party_size NOT BETWEEN r.reservation_min_party_size AND r.reservation_max_party_size THEN RAISE EXCEPTION 'Bookings allow % to % guests', r.reservation_min_party_size, r.reservation_max_party_size; END IF;
 IF TG_OP = 'INSERT' OR NEW.reservation_start <> OLD.reservation_start THEN
  IF NEW.reservation_start <= now() OR NEW.reservation_start < now() + make_interval(mins => r.reservation_notice_minutes) THEN RAISE EXCEPTION 'Please allow at least % minutes notice', r.reservation_notice_minutes; END IF;
 END IF;
 local_start := NEW.reservation_start AT TIME ZONE r.timezone;
 IF local_start::date > (now() AT TIME ZONE r.timezone)::date + r.reservation_advance_days THEN RAISE EXCEPTION 'Booking date is outside the advance window'; END IF;
 SELECT * INTO special FROM public.reservation_special_dates WHERE restaurant_id=r.id AND date=local_start::date;
 IF FOUND THEN
  IF special.is_closed OR local_start::time < special.open_time OR local_start::time >= special.close_time THEN RAISE EXCEPTION 'That time is unavailable on this special date'; END IF;
 ELSE
  IF NOT EXISTS (SELECT 1 FROM public.opening_hours h WHERE h.restaurant_id=r.id AND h.day_of_week=extract(dow FROM local_start)::int AND NOT h.is_closed AND ((local_start::time >= h.open_time AND local_start::time < h.close_time) OR (local_start::time >= h.second_open_time AND local_start::time < h.second_close_time))) THEN RAISE EXCEPTION 'That reservation time is outside opening hours'; END IF;
 END IF;
 IF NEW.source <> 'manual' AND r.reservation_guest_email_required AND trim(NEW.customer_email)='' THEN RAISE EXCEPTION 'A guest email address is required'; END IF;
 IF NEW.source <> 'manual' AND r.reservation_question_required AND trim(NEW.custom_answer)='' THEN RAISE EXCEPTION 'Please answer the restaurant booking question'; END IF;
 SELECT coalesce(sum(party_size),0) INTO total FROM public.reservations WHERE restaurant_id=r.id AND id<>NEW.id AND status IN ('pending','confirmed','arrived') AND reservation_start < NEW.reservation_start + make_interval(mins=>r.reservation_slot_minutes) AND reservation_start + make_interval(mins=>r.reservation_slot_minutes) > NEW.reservation_start;
 IF total + NEW.party_size > r.reservation_capacity THEN RAISE EXCEPTION 'That time slot does not have enough capacity'; END IF;
 IF NEW.seating_area_id IS NOT NULL THEN
  SELECT * INTO area FROM public.seating_areas WHERE id=NEW.seating_area_id AND restaurant_id=r.id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'That seating area is unavailable'; END IF;
  SELECT coalesce(sum(party_size),0) INTO area_total FROM public.reservations WHERE restaurant_id=r.id AND seating_area_id=area.id AND id<>NEW.id AND status IN ('pending','confirmed','arrived') AND reservation_start < NEW.reservation_start + make_interval(mins=>r.reservation_slot_minutes) AND reservation_start + make_interval(mins=>r.reservation_slot_minutes) > NEW.reservation_start;
  IF area_total + NEW.party_size > area.capacity THEN RAISE EXCEPTION 'That seating area does not have enough capacity'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_advanced_reservation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER validate_advanced_reservation BEFORE INSERT OR UPDATE ON public.reservations FOR EACH ROW EXECUTE FUNCTION public.validate_advanced_reservation();
CREATE INDEX reservations_active_capacity ON public.reservations (restaurant_id, reservation_start) WHERE status IN ('pending','confirmed','arrived');