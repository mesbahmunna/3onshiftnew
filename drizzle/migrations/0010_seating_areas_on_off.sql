ALTER TABLE public.restaurants ADD COLUMN reservation_seating_enabled boolean NOT NULL DEFAULT true;
CREATE OR REPLACE FUNCTION public.validate_advanced_reservation() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.restaurants; special public.reservation_special_dates; area public.seating_areas; local_start timestamp; total integer; area_total integer;
BEGIN
 IF TG_OP = 'UPDATE' THEN
  IF NEW.restaurant_id <> OLD.restaurant_id THEN RAISE EXCEPTION 'A reservation cannot be moved to another restaurant'; END IF;
  IF NEW.status IN ('cancelled','rejected','completed') THEN RETURN NEW; END IF;
  -- A booking that already holds its place keeps it: status-only changes (approve, arrived) skip the booking rules.
  IF OLD.status IN ('pending','confirmed','arrived') AND NEW.reservation_start = OLD.reservation_start AND NEW.party_size = OLD.party_size AND NEW.seating_area_id IS NOT DISTINCT FROM OLD.seating_area_id THEN RETURN NEW; END IF;
 END IF;
 SELECT * INTO r FROM public.restaurants WHERE id=NEW.restaurant_id FOR UPDATE;
 IF NOT FOUND OR NOT r.reservations_enabled THEN RAISE EXCEPTION 'Reservations are not currently enabled'; END IF;
 -- Seating areas switched off: new bookings carry no area; an existing booking keeps the one it has.
 IF NOT r.reservation_seating_enabled THEN
  IF TG_OP = 'INSERT' THEN NEW.seating_area_id := NULL;
  ELSIF NEW.seating_area_id IS NOT NULL AND NEW.seating_area_id IS DISTINCT FROM OLD.seating_area_id THEN RAISE EXCEPTION 'Seating areas are switched off for this restaurant'; END IF;
 END IF;
 IF TG_OP = 'INSERT' AND NEW.source <> 'manual' AND r.reservation_requires_approval AND NEW.status = 'confirmed' THEN NEW.status := 'pending'; END IF;
 IF NEW.party_size NOT BETWEEN r.reservation_min_party_size AND r.reservation_max_party_size THEN RAISE EXCEPTION 'Bookings allow % to % guests', r.reservation_min_party_size, r.reservation_max_party_size; END IF;
 IF TG_OP = 'INSERT' OR NEW.reservation_start <> OLD.reservation_start OR OLD.status NOT IN ('pending','confirmed','arrived') THEN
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
 IF TG_OP = 'INSERT' AND NEW.source <> 'manual' AND r.reservation_guest_email_required AND trim(NEW.customer_email)='' THEN RAISE EXCEPTION 'A guest email address is required'; END IF;
 IF TG_OP = 'INSERT' AND NEW.source <> 'manual' AND r.reservation_question_required AND trim(NEW.custom_answer)='' THEN RAISE EXCEPTION 'Please answer the restaurant booking question'; END IF;
 SELECT coalesce(sum(party_size),0) INTO total FROM public.reservations WHERE restaurant_id=r.id AND id<>NEW.id AND status IN ('pending','confirmed','arrived') AND reservation_start < NEW.reservation_start + make_interval(mins=>r.reservation_slot_minutes) AND reservation_start + make_interval(mins=>r.reservation_slot_minutes) > NEW.reservation_start;
 IF total + NEW.party_size > r.reservation_capacity THEN RAISE EXCEPTION 'That time slot does not have enough capacity'; END IF;
 IF NEW.seating_area_id IS NOT NULL AND r.reservation_seating_enabled THEN
  SELECT * INTO area FROM public.seating_areas WHERE id=NEW.seating_area_id AND restaurant_id=r.id AND active;
  IF NOT FOUND THEN RAISE EXCEPTION 'That seating area is unavailable'; END IF;
  SELECT coalesce(sum(party_size),0) INTO area_total FROM public.reservations WHERE restaurant_id=r.id AND seating_area_id=area.id AND id<>NEW.id AND status IN ('pending','confirmed','arrived') AND reservation_start < NEW.reservation_start + make_interval(mins=>r.reservation_slot_minutes) AND reservation_start + make_interval(mins=>r.reservation_slot_minutes) > NEW.reservation_start;
  IF area_total + NEW.party_size > area.capacity THEN RAISE EXCEPTION 'That seating area does not have enough capacity'; END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.validate_advanced_reservation() FROM PUBLIC, anon, authenticated;